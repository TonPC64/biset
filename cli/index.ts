#!/usr/bin/env bun
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { findOptionText, STORES, TYPES } from '../src/utils/options'
import {
  buildReportRows,
  computeReports,
  formatReportDate,
  toClipboardText,
  type ReportItem
} from '../src/utils/report'
import { isValidSheetUrl, monthTabName, sendToSheet, testSheetConnection } from '../src/utils/sheetSync'
import { GEMINI_MODEL, parseGeminiScanResult, RECEIPT_OCR_PROMPT } from '../src/utils/geminiOcr'
import { parseReceipt } from '../src/utils/receiptParser'
import {
  getConfigPath,
  loadConfig,
  maskSecret,
  parsePeopleJson,
  resolveGeminiKey,
  resolvePeople,
  resolveScanCommand,
  resolveSheetUrl,
  saveConfig
} from './config'

const USAGE = `Biset CLI — split shared grocery/household expenses (designed for humans and AI CLIs)

USAGE
  biset <command> [options]

COMMANDS
  list [stores|types|all]       List valid store and category keys (default: all)
  config path                   Show config file path
  config show                   Show current config (secrets masked)
  config set-people <json>      Save people array, e.g. '[{"name":"Ton","percentage":65},{"name":"Amm","percentage":35}]'
  config set-sheet-url <url>    Save Google Apps Script Web app URL
  config clear-sheet-url        Remove saved Google Sheet URL
  config set-gemini-key <key>   Save Gemini API key for receipt OCR
  config clear-gemini-key       Remove saved Gemini API key
  config set-scan-cmd <cmd>     Save external AI agent/OCR command for scan
  config clear-scan-cmd         Remove saved external scan command
  report                        Group items by category and compute split report
  scan <image-path>             OCR a receipt image into [{name, price}] items
  sheet test                    Test connection to the configured Google Sheet
  help                          Show this help message

OPTIONS (report)
  --store <key>                 Required store key (see: biset list stores)
  --date <YYYY-MM-DD>           Bill date (default: today local date)
  --payer <index|name>          Who paid: 0-based index or name (default: 0)
  --items <json>                JSON array of { "name": string, "type": string, "price": number }
  --items-file <path>           Read items JSON array from a file (otherwise reads stdin)
  --people <json>               Override saved people for this run
  --format <json|tsv>           Output format (default: json)
  --send                        Append the report rows to Google Sheet

OPTIONS (scan)
  --engine <auto|gemini|tesseract|command>
                                OCR engine (default: auto — command if set, else Gemini, else Tesseract)
  --cmd <command>               External AI agent/OCR command (placeholders: {image}, {prompt};
                                also passed via stdin and BISET_IMAGE_PATH / BISET_MIME_TYPE / BISET_OCR_PROMPT)
  --format <json|text>          Output format (default: json)

OPTIONS (list, config, sheet)
  --format <json|text>          Output format (default: json)
  --url <url>                   Override sheet URL (sheet test only)

ENVIRONMENT
  BISET_CONFIG                  Override config file path (default: ~/.config/biset/config.json)
  GEMINI_API_KEY                Override Gemini API key
  BISET_SCAN_COMMAND            Override external scan command
  BISET_SHEET_URL               Override Google Sheet Web app URL

EXAMPLES
  biset list --format json
  biset config set-people '[{"name":"Ton","percentage":65},{"name":"Amm","percentage":35}]'
  echo '[{"name":"Milk","type":"week1","price":45},{"name":"Apples","type":"fruits","price":80}]' | biset report --store tops
  biset scan ./receipt.jpg --engine gemini
  biset scan ./receipt.jpg --engine command --cmd 'claude -p "Read the receipt image at {image}"'
  biset report --store tops --date 2026-09-27 --items-file items.json --format tsv --send
`

class CliUsageError extends Error {}

interface Io {
  stdout: (text: string) => void
  stderr: (text: string) => void
  readStdin: () => Promise<string>
  env: NodeJS.ProcessEnv
}

function defaultIo(): Io {
  return {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
    readStdin: async () => {
      if (process.stdin.isTTY) return ''
      const chunks: Buffer[] = []
      for await (const chunk of process.stdin) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      }
      return Buffer.concat(chunks).toString('utf8')
    },
    env: process.env
  }
}

function writeJson(io: Io, data: unknown): void {
  io.stdout(JSON.stringify(data, null, 2) + '\n')
}

function parseReportItems(raw: string): ReportItem[] {
  const trimmed = raw.trim()
  if (!trimmed) {
    throw new CliUsageError('No items provided. Pass --items <json>, --items-file <path>, or pipe JSON to stdin.')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    throw new CliUsageError('Items must be a valid JSON array of { "name": string, "type": string, "price": number }.')
  }
  if (!Array.isArray(parsed)) {
    throw new CliUsageError('Items must be a JSON array.')
  }

  const validTypes = new Set(TYPES.map((t) => t.value))
  const items: ReportItem[] = []
  for (let i = 0; i < parsed.length; i++) {
    const entry = parsed[i] as Record<string, unknown>
    const name = String(entry?.name ?? '').trim()
    const type = entry?.type == null ? null : String(entry.type).trim()
    const price = Number(entry?.price)
    if (!name) throw new CliUsageError(`Item [${i}] is missing "name".`)
    if (!type || !validTypes.has(type)) {
      throw new CliUsageError(
        `Item [${i}] ("${name}") has invalid type "${type ?? ''}". Valid types: ${[...validTypes].join(', ')}.`
      )
    }
    if (!Number.isFinite(price)) {
      throw new CliUsageError(`Item [${i}] ("${name}") has invalid "price".`)
    }
    items.push({ name, type, price })
  }
  return items
}

function resolvePayerIndex(raw: string | undefined, people: { name: string }[]): number {
  if (raw === undefined || raw === '') return 0
  if (/^\d+$/.test(raw)) {
    const idx = Number(raw)
    if (idx < 0 || idx >= people.length) {
      throw new CliUsageError(`Invalid --payer index ${idx} (must be 0..${people.length - 1}).`)
    }
    return idx
  }
  const idx = people.findIndex((p) => p.name.toLowerCase() === raw.toLowerCase())
  if (idx === -1) {
    throw new CliUsageError(
      `Unknown payer "${raw}". People: ${people.map((p, i) => `${i}:${p.name}`).join(', ')}.`
    )
  }
  return idx
}

function validateIsoDate(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new CliUsageError(`Invalid --date "${date}". Expected YYYY-MM-DD.`)
  }
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    throw new CliUsageError(`Invalid calendar date "${date}".`)
  }
  return date
}

function imageMimeType(filePath: string): string {
  const ext = extname(filePath).toLowerCase()
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg'
    case '.png':
      return 'image/png'
    case '.webp':
      return 'image/webp'
    case '.heic':
      return 'image/heic'
    case '.heif':
      return 'image/heif'
    default:
      return 'image/jpeg'
  }
}

async function handleList(args: string[], io: Io): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      format: { type: 'string', default: 'json' }
    }
  })
  const scope = (positionals[0] ?? 'all').toLowerCase()
  if (scope !== 'all' && scope !== 'stores' && scope !== 'types') {
    throw new CliUsageError(`Unknown list target "${scope}". Expected: all, stores, or types.`)
  }
  const format = values.format ?? 'json'
  if (format === 'text') {
    const lines: string[] = []
    if (scope === 'all' || scope === 'stores') {
      lines.push('Stores:')
      for (const s of STORES) lines.push(`  ${s.value.padEnd(14)} ${s.text}`)
    }
    if (scope === 'all' || scope === 'types') {
      if (lines.length) lines.push('')
      lines.push('Categories (types):')
      for (const t of TYPES) lines.push(`  ${t.value.padEnd(14)} ${t.text}`)
    }
    io.stdout(lines.join('\n') + '\n')
    return 0
  }

  const out: Record<string, unknown> = {}
  if (scope === 'all' || scope === 'stores') out.stores = STORES
  if (scope === 'all' || scope === 'types') out.types = TYPES
  writeJson(io, out)
  return 0
}

async function handleConfig(args: string[], io: Io): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      format: { type: 'string', default: 'json' }
    }
  })
  const sub = (positionals[0] ?? 'show').toLowerCase()
  const configPath = getConfigPath(io.env)
  const config = loadConfig(configPath)
  const format = values.format ?? 'json'

  if (sub === 'path') {
    if (format === 'text') io.stdout(configPath + '\n')
    else writeJson(io, { path: configPath })
    return 0
  }

  if (sub === 'show') {
    const view = {
      path: configPath,
      people: config.people ?? null,
      sheetUrl: config.sheetUrl ?? null,
      geminiApiKey: maskSecret(config.geminiApiKey),
      scanCommand: config.scanCommand ?? null,
      envOverrides: {
        GEMINI_API_KEY: Boolean(io.env.GEMINI_API_KEY),
        BISET_SCAN_COMMAND: Boolean(io.env.BISET_SCAN_COMMAND),
        BISET_SHEET_URL: Boolean(io.env.BISET_SHEET_URL)
      }
    }
    if (format === 'text') {
      io.stdout(
        [
          `Config: ${view.path}`,
          `People: ${view.people ? view.people.map((p) => `${p.name} (${p.percentage}%)`).join(', ') : '(not set)'}`,
          `Sheet URL: ${view.sheetUrl ?? '(not set)'}`,
          `Gemini key: ${view.geminiApiKey ?? '(not set)'}`,
          `Scan command: ${view.scanCommand ?? '(not set)'}`
        ].join('\n') + '\n'
      )
    } else {
      writeJson(io, view)
    }
    return 0
  }

  if (sub === 'set-people') {
    const raw = positionals[1]
    if (!raw) throw new CliUsageError('Usage: biset config set-people \'<json-array>\'')
    config.people = parsePeopleJson(raw)
    saveConfig(config, configPath)
    writeJson(io, { ok: true, people: config.people })
    return 0
  }

  if (sub === 'set-sheet-url') {
    const url = positionals[1]?.trim()
    if (!url || !isValidSheetUrl(url)) {
      throw new CliUsageError(
        'Usage: biset config set-sheet-url https://script.google.com/macros/s/<id>/exec'
      )
    }
    config.sheetUrl = url
    saveConfig(config, configPath)
    writeJson(io, { ok: true, sheetUrl: url })
    return 0
  }

  if (sub === 'clear-sheet-url') {
    delete config.sheetUrl
    saveConfig(config, configPath)
    writeJson(io, { ok: true, sheetUrl: null })
    return 0
  }

  if (sub === 'set-gemini-key') {
    const key = positionals[1]?.trim()
    if (!key) throw new CliUsageError('Usage: biset config set-gemini-key <api-key>')
    config.geminiApiKey = key
    saveConfig(config, configPath)
    writeJson(io, { ok: true, geminiApiKey: maskSecret(key) })
    return 0
  }

  if (sub === 'clear-gemini-key') {
    delete config.geminiApiKey
    saveConfig(config, configPath)
    writeJson(io, { ok: true, geminiApiKey: null })
    return 0
  }

  if (sub === 'set-scan-cmd') {
    const cmd = positionals.slice(1).join(' ').trim()
    if (!cmd) throw new CliUsageError('Usage: biset config set-scan-cmd <command>')
    config.scanCommand = cmd
    saveConfig(config, configPath)
    writeJson(io, { ok: true, scanCommand: cmd })
    return 0
  }

  if (sub === 'clear-scan-cmd') {
    delete config.scanCommand
    saveConfig(config, configPath)
    writeJson(io, { ok: true, scanCommand: null })
    return 0
  }

  throw new CliUsageError(`Unknown config command "${sub}".`)
}

async function handleReport(args: string[], io: Io): Promise<number> {
  const { values } = parseArgs({
    args,
    allowPositionals: false,
    options: {
      store: { type: 'string' },
      date: { type: 'string' },
      payer: { type: 'string' },
      items: { type: 'string' },
      'items-file': { type: 'string' },
      people: { type: 'string' },
      format: { type: 'string', default: 'json' },
      send: { type: 'boolean', default: false }
    }
  })

  if (!values.store) {
    throw new CliUsageError('Missing required --store <key>. Run `biset list stores` to see valid keys.')
  }
  const storeText = findOptionText(values.store, STORES)
  if (!storeText) {
    throw new CliUsageError(
      `Unknown store "${values.store}". Valid stores: ${STORES.map((s) => s.value).join(', ')}.`
    )
  }

  const format = (values.format ?? 'json').toLowerCase()
  if (format !== 'json' && format !== 'tsv') {
    throw new CliUsageError(`Invalid --format "${format}". Expected: json or tsv.`)
  }

  const config = loadConfig(getConfigPath(io.env))
  const people = resolvePeople(config, values.people)
  if (!people) {
    throw new CliUsageError(
      'People are not configured. Run `biset config set-people \'<json>\'` or pass --people \'<json>\'.'
    )
  }

  const payerIndex = resolvePayerIndex(values.payer, people)
  const billDate = validateIsoDate(values.date ?? new Date().toLocaleDateString('en-CA'))

  let rawItems: string
  if (values.items !== undefined) {
    rawItems = values.items
  } else if (values['items-file']) {
    rawItems = readFileSync(values['items-file'], 'utf8')
  } else {
    rawItems = await io.readStdin()
  }

  const items = parseReportItems(rawItems)
  const reports = computeReports(items, people, payerIndex, TYPES)
  const rows = buildReportRows(reports, {
    billDate,
    storeText,
    typeText: (k) => findOptionText(k, TYPES)
  })
  const tsv = toClipboardText(rows, formatReportDate)

  let sent: Awaited<ReturnType<typeof sendToSheet>> | undefined
  if (values.send) {
    if (people.length !== 2) {
      throw new CliUsageError('Send to Sheet requires exactly 2 people (matching the Sheet template).')
    }
    const sheetUrl = resolveSheetUrl(config, io.env)
    if (!sheetUrl) {
      throw new CliUsageError(
        'Google Sheet URL not configured. Run `biset config set-sheet-url <url>` or set BISET_SHEET_URL.'
      )
    }
    sent = await sendToSheet(sheetUrl, { tab: monthTabName(billDate), rows })
  }

  if (format === 'tsv') {
    io.stdout(tsv + '\n')
    if (sent) {
      io.stderr(`Sent ${sent.count} row(s) to ${sent.tab}${sent.created ? ' (new tab)' : ''}\n`)
    }
    return 0
  }

  writeJson(io, {
    billDate,
    store: { key: values.store, text: storeText },
    payer: { index: payerIndex, name: people[payerIndex].name },
    people,
    total: Math.round(reports.reduce((s, r) => s + r.priceSum, 0) * 100) / 100,
    reports,
    rows,
    tsv,
    ...(sent ? { sent } : {})
  })
  return 0
}

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`
}

function extractAgentScanResult(stdout: string) {
  const trimmed = stdout.trim()
  if (!trimmed) {
    throw new Error('Scan command produced empty output (expected JSON).')
  }
  try {
    return parseGeminiScanResult(trimmed)
  } catch {
    // Agents may wrap JSON in prose or a fenced code block.
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
    if (fenced) {
      return parseGeminiScanResult(fenced[1])
    }
    const firstBrace = trimmed.indexOf('{')
    const lastBrace = trimmed.lastIndexOf('}')
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return parseGeminiScanResult(trimmed.slice(firstBrace, lastBrace + 1))
    }
    const firstBracket = trimmed.indexOf('[')
    const lastBracket = trimmed.lastIndexOf(']')
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      return parseGeminiScanResult(trimmed.slice(firstBracket, lastBracket + 1))
    }
    throw new Error('Scan command output did not contain valid JSON.')
  }
}

function runScanCommand(
  commandTemplate: string,
  absImagePath: string,
  mimeType: string,
  prompt: string,
  env: NodeJS.ProcessEnv
): Promise<string> {
  const command = commandTemplate
    .replace(/(?:"\{image\}"|'\{image\}'|\{image\})/g, () => shellQuote(absImagePath))
    .replace(/(?:"\{prompt\}"|'\{prompt\}'|\{prompt\})/g, () => shellQuote(prompt))

  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, {
      shell: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...env,
        BISET_IMAGE_PATH: absImagePath,
        BISET_MIME_TYPE: mimeType,
        BISET_OCR_PROMPT: prompt
      }
    })

    const stdoutChunks: Buffer[] = []
    const stderrChunks: Buffer[] = []

    child.stdout.on('data', (chunk: Buffer) => stdoutChunks.push(chunk))
    child.stderr.on('data', (chunk: Buffer) => stderrChunks.push(chunk))
    child.on('error', (err) => reject(err))
    child.stdin.on('error', () => {
      // Child may exit before consuming stdin (e.g. when using {prompt} or env vars).
    })
    child.stdin.end(prompt, 'utf8')

    child.on('close', (code) => {
      const stdout = Buffer.concat(stdoutChunks).toString('utf8')
      const stderr = Buffer.concat(stderrChunks).toString('utf8').trim()
      if (code !== 0) {
        reject(new Error(`Scan command exited with code ${code}${stderr ? `: ${stderr}` : ''}`))
        return
      }
      resolvePromise(stdout)
    })
  })
}

async function handleScan(args: string[], io: Io): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      engine: { type: 'string', default: 'auto' },
      cmd: { type: 'string' },
      format: { type: 'string', default: 'json' }
    }
  })

  const imagePath = positionals[0]
  if (!imagePath) {
    throw new CliUsageError(
      'Usage: biset scan <image-path> [--engine auto|gemini|tesseract|command] [--cmd <command>]'
    )
  }

  const absImagePath = resolve(imagePath)
  if (!existsSync(absImagePath)) {
    throw new CliUsageError(`Image file not found: ${absImagePath}`)
  }

  const config = loadConfig(getConfigPath(io.env))
  const scanCommand = resolveScanCommand(config, io.env, values.cmd)
  const geminiKey = resolveGeminiKey(config, io.env)
  const requested = (values.engine ?? 'auto').toLowerCase()
  const engine =
    requested === 'auto'
      ? scanCommand
        ? 'command'
        : geminiKey
          ? 'gemini'
          : 'tesseract'
      : requested

  if (engine !== 'gemini' && engine !== 'tesseract' && engine !== 'command') {
    throw new CliUsageError(
      `Invalid --engine "${engine}". Expected: auto, gemini, tesseract, or command.`
    )
  }

  let items
  let date: string | null = null
  let store: string | null = null
  let week: string | null = null
  let printedTotal: number | null = null
  let totalMatches: boolean | null = null
  if (engine === 'command') {
    if (!scanCommand) {
      throw new CliUsageError(
        'Scan command not set. Pass --cmd <command>, run `biset config set-scan-cmd <command>`, or set BISET_SCAN_COMMAND.'
      )
    }
    const mimeType = imageMimeType(absImagePath)
    const stdout = await runScanCommand(scanCommand, absImagePath, mimeType, RECEIPT_OCR_PROMPT, io.env)
    const scanned = extractAgentScanResult(stdout)
    items = scanned.items
    date = scanned.date
    store = scanned.store
    week = scanned.week
  } else if (engine === 'gemini') {
    if (!geminiKey) {
      throw new CliUsageError(
        'Gemini API key not set. Run `biset config set-gemini-key <key>`, set GEMINI_API_KEY, or use --engine tesseract.'
      )
    }
    const data = readFileSync(absImagePath).toString('base64')
    const mimeType = imageMimeType(absImagePath)
    const { GoogleGenerativeAI } = await import('@google/generative-ai')
    const genAI = new GoogleGenerativeAI(geminiKey)
    const model = genAI.getGenerativeModel({ model: GEMINI_MODEL })
    const result = await model.generateContent([
      RECEIPT_OCR_PROMPT,
      { inlineData: { data, mimeType } }
    ])
    const scanned = parseGeminiScanResult(result.response.text())
    items = scanned.items
    date = scanned.date
    store = scanned.store
    week = scanned.week
  } else {
    const { createWorker } = await import('tesseract.js')
    const worker = await createWorker('tha+eng')
    try {
      const { data } = await worker.recognize(absImagePath)
      const scanned = parseReceipt(data.text)
      items = scanned.items
      date = scanned.date
      store = scanned.store
      week = scanned.week
      printedTotal = scanned.printedTotal
      totalMatches = scanned.totalMatches
    } finally {
      await worker.terminate()
    }
  }

  if (values.format === 'text') {
    for (const item of items) {
      const cat = item.type ? `\t${item.type}` : ''
      io.stdout(`${item.price.toFixed(2)}\t${item.name}${cat}\n`)
    }
    return 0
  }

  writeJson(io, {
    engine,
    date,
    store,
    week,
    ...(printedTotal !== null ? { printedTotal, totalMatches } : {}),
    items
  })
  return 0
}

async function handleSheet(args: string[], io: Io): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      url: { type: 'string' },
      format: { type: 'string', default: 'json' }
    }
  })
  const sub = (positionals[0] ?? 'test').toLowerCase()
  if (sub !== 'test') {
    throw new CliUsageError(`Unknown sheet command "${sub}". Expected: test.`)
  }
  const config = loadConfig(getConfigPath(io.env))
  const url = resolveSheetUrl(config, io.env, values.url)
  if (!url) {
    throw new CliUsageError(
      'Google Sheet URL not configured. Run `biset config set-sheet-url <url>` or pass --url <url>.'
    )
  }
  const sheet = await testSheetConnection(url)
  if (values.format === 'text') {
    io.stdout(`Connected to ${sheet}\n`)
  } else {
    writeJson(io, { ok: true, sheet })
  }
  return 0
}

export async function runCli(argv: string[], io: Io = defaultIo()): Promise<number> {
  const [command, ...rest] = argv
  try {
    if (!command || command === 'help' || command === '--help' || command === '-h') {
      io.stdout(USAGE)
      return 0
    }
    switch (command) {
      case 'list':
        return await handleList(rest, io)
      case 'config':
        return await handleConfig(rest, io)
      case 'report':
        return await handleReport(rest, io)
      case 'scan':
        return await handleScan(rest, io)
      case 'sheet':
        return await handleSheet(rest, io)
      default:
        throw new CliUsageError(`Unknown command "${command}". Run \`biset --help\` for usage.`)
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    io.stderr(`Error: ${message}\n`)
    return err instanceof CliUsageError ? 2 : 1
  }
}

if (import.meta.main) {
  runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code
  })
}
