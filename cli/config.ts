import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { validatePeople, type Person } from '../src/utils/peopleSettings'
import { isValidSheetUrl } from '../src/utils/sheetSync'

export interface CliConfig {
  people?: Person[]
  sheetUrl?: string
  geminiApiKey?: string
  scanCommand?: string
}

export function getConfigPath(env: NodeJS.ProcessEnv = process.env): string {
  if (env.BISET_CONFIG) return env.BISET_CONFIG
  const xdg = env.XDG_CONFIG_HOME
  const base = xdg || join(homedir(), '.config')
  return join(base, 'biset', 'config.json')
}

export function loadConfig(configPath = getConfigPath()): CliConfig {
  if (!existsSync(configPath)) return {}
  const raw = readFileSync(configPath, 'utf8')
  const parsed: unknown = JSON.parse(raw)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  return parsed as CliConfig
}

export function saveConfig(config: CliConfig, configPath = getConfigPath()): void {
  mkdirSync(dirname(configPath), { recursive: true })
  writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', {
    encoding: 'utf8',
    mode: 0o600
  })
}

export function parsePeopleJson(raw: string): Person[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('People must be a valid JSON array like [{"name":"Alice","percentage":50},...]')
  }
  if (!Array.isArray(parsed)) {
    throw new Error('People must be a JSON array')
  }
  const people: Person[] = parsed.map((p) => ({
    name: String((p as Record<string, unknown>)?.name ?? '').trim(),
    percentage: Number((p as Record<string, unknown>)?.percentage)
  }))
  const err = validatePeople(people)
  if (err) throw new Error(err)
  return people
}

export function resolvePeople(
  config: CliConfig,
  overrideJson?: string
): Person[] | null {
  if (overrideJson !== undefined) return parsePeopleJson(overrideJson)
  if (!config.people) return null
  return validatePeople(config.people) === null ? config.people : null
}

export function resolveSheetUrl(
  config: CliConfig,
  env: NodeJS.ProcessEnv = process.env,
  overrideUrl?: string
): string | null {
  const candidate = overrideUrl ?? env.BISET_SHEET_URL ?? config.sheetUrl
  if (!candidate) return null
  const trimmed = candidate.trim()
  if (!isValidSheetUrl(trimmed)) {
    throw new Error('Invalid Google Apps Script Web app URL (expected https://script.google.com/macros/s/.../exec)')
  }
  return trimmed
}

export function resolveGeminiKey(
  config: CliConfig,
  env: NodeJS.ProcessEnv = process.env
): string | null {
  const candidate = env.GEMINI_API_KEY ?? config.geminiApiKey
  return candidate ? candidate.trim() || null : null
}

export function resolveScanCommand(
  config: CliConfig,
  env: NodeJS.ProcessEnv = process.env,
  overrideCmd?: string
): string | null {
  const candidate = overrideCmd ?? env.BISET_SCAN_COMMAND ?? config.scanCommand
  return candidate ? candidate.trim() || null : null
}

export function maskSecret(value: string | undefined): string | null {
  if (!value) return null
  if (value.length <= 8) return '***'
  return `${value.slice(0, 4)}...${value.slice(-4)}`
}
