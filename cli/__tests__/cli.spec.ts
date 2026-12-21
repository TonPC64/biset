import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runCli } from '../index'
import { maskSecret } from '../config'

function makeIo(configPath: string, stdin = '', extraEnv: NodeJS.ProcessEnv = {}) {
  let stdout = ''
  let stderr = ''
  return {
    io: {
      stdout: (t: string) => {
        stdout += t
      },
      stderr: (t: string) => {
        stderr += t
      },
      readStdin: async () => stdin,
      env: { BISET_CONFIG: configPath, ...extraEnv }
    },
    getStdout: () => stdout,
    getStderr: () => stderr
  }
}

describe('biset CLI', () => {
  let dir: string
  let configPath: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'biset-cli-'))
    configPath = join(dir, 'config.json')
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('prints help text with exit code 0', async () => {
    const h = makeIo(configPath)
    const code = await runCli(['--help'], h.io)
    expect(code).toBe(0)
    expect(h.getStdout()).toContain('Biset CLI')
    expect(h.getStdout()).toContain('report')
    expect(h.getStdout()).toContain('scan')
  })

  it('lists stores and categories as JSON', async () => {
    const h = makeIo(configPath)
    const code = await runCli(['list'], h.io)
    expect(code).toBe(0)
    const parsed = JSON.parse(h.getStdout())
    expect(parsed.stores.some((s: { value: string }) => s.value === 'tops')).toBe(true)
    expect(parsed.types.some((t: { value: string }) => t.value === 'week1')).toBe(true)
  })

  it('saves and masks config values', async () => {
    const setPeople = makeIo(configPath)
    expect(
      await runCli(
        ['config', 'set-people', '[{"name":"Ton","percentage":65},{"name":"Amm","percentage":35}]'],
        setPeople.io
      )
    ).toBe(0)

    const setKey = makeIo(configPath)
    expect(await runCli(['config', 'set-gemini-key', 'AIzaSy1234567890'], setKey.io)).toBe(0)

    const show = makeIo(configPath)
    expect(await runCli(['config', 'show'], show.io)).toBe(0)
    const data = JSON.parse(show.getStdout())
    expect(data.people).toEqual([
      { name: 'Ton', percentage: 65 },
      { name: 'Amm', percentage: 35 }
    ])
    expect(data.geminiApiKey).toBe('AIza...7890')
    expect(maskSecret('short')).toBe('***')
  })

  it('generates JSON and TSV reports from stdin and --items-file', async () => {
    const peopleJson = '[{"name":"Ton","percentage":65},{"name":"Amm","percentage":35}]'
    await runCli(['config', 'set-people', peopleJson], makeIo(configPath).io)

    const items = JSON.stringify([
      { name: 'milk', type: 'week1', price: 40 },
      { name: 'rice', type: 'week1', price: 189.5 },
      { name: 'mango', type: 'fruits', price: 12.5 }
    ])

    const jsonRun = makeIo(configPath, items)
    const code = await runCli(
      ['report', '--store', 'tops', '--date', '2026-09-27', '--payer', 'Ton'],
      jsonRun.io
    )
    expect(code).toBe(0)
    const out = JSON.parse(jsonRun.getStdout())
    expect(out.total).toBe(242)
    expect(out.payer).toEqual({ index: 0, name: 'Ton' })
    expect(out.rows).toEqual([
      ['2026-09-27', 'milk rice', '=40+189.5', 'Weekly Meal 1st', 'Tops', 'Ton', 149.5, 'Amm', 80],
      ['', 'mango', '=12.5', 'Fruits', 'Tops', 'Ton', 8.5, 'Amm', 4]
    ])

    const itemsFile = join(dir, 'items.json')
    writeFileSync(itemsFile, items, 'utf8')
    const tsvRun = makeIo(configPath)
    expect(
      await runCli(
        ['report', '--store', 'tops', '--date', '2026-09-27', '--items-file', itemsFile, '--format', 'tsv'],
        tsvRun.io
      )
    ).toBe(0)
    expect(tsvRun.getStdout()).toContain('milk rice\t=40+189.5\tWeekly Meal 1st\tTops\tTon\t149.5\tAmm\t80')
  })

  it('returns exit code 2 on invalid store or category', async () => {
    const h = makeIo(configPath, '[{"name":"milk","type":"bad_type","price":10}]')
    expect(
      await runCli(
        [
          'report',
          '--store',
          'tops',
          '--people',
          '[{"name":"A","percentage":50},{"name":"B","percentage":50}]'
        ],
        h.io
      )
    ).toBe(2)
    expect(h.getStderr()).toContain('invalid type')
  })
})
