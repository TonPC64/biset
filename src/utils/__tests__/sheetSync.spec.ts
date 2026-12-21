import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import {
  isValidSheetUrl,
  loadSheetUrl,
  saveSheetUrl,
  clearSheetUrl,
  monthTabName,
  SHEET_URL_STORAGE_KEY,
  sendToSheet,
  testSheetConnection
} from '../sheetSync'

const URL = 'https://script.google.com/macros/s/AKfycbys-x6gReCD85_ye/exec'

describe('isValidSheetUrl', () => {
  it('accepts a deployed web app /exec URL', () => {
    expect(isValidSheetUrl(URL)).toBe(true)
  })
  it('accepts surrounding whitespace (pasted from Apps Script)', () => {
    expect(isValidSheetUrl(`  ${URL}\n`)).toBe(true)
  })
  it('rejects /dev, /edit, other hosts and http', () => {
    expect(isValidSheetUrl(URL.replace('/exec', '/dev'))).toBe(false)
    expect(isValidSheetUrl('https://script.google.com/home/projects/abc/edit')).toBe(false)
    expect(isValidSheetUrl('https://example.com/macros/s/abc/exec')).toBe(false)
    expect(isValidSheetUrl(URL.replace('https', 'http'))).toBe(false)
  })
})

describe('sheet URL storage', () => {
  beforeEach(() => localStorage.clear())
  it('is null when not connected', () => {
    expect(loadSheetUrl()).toBeNull()
  })
  it('saves trimmed, loads, and clears', () => {
    saveSheetUrl(` ${URL} `)
    expect(localStorage.getItem(SHEET_URL_STORAGE_KEY)).toBe(URL)
    expect(loadSheetUrl()).toBe(URL)
    clearSheetUrl()
    expect(loadSheetUrl()).toBeNull()
  })
  it('ignores an invalid stored value', () => {
    localStorage.setItem(SHEET_URL_STORAGE_KEY, 'https://example.com')
    expect(loadSheetUrl()).toBeNull()
  })
})

describe('monthTabName', () => {
  it('uses Thai short month and 2-digit Buddhist-era year', () => {
    expect(monthTabName('2026-09-27')).toBe('ก.ย. 69')
  })
  it('covers every month', () => {
    const names = Array.from({ length: 12 }, (_, m) =>
      monthTabName(`2026-${String(m + 1).padStart(2, '0')}-15`)
    )
    expect(names).toEqual([
      'ม.ค. 69',
      'ก.พ. 69',
      'มี.ค. 69',
      'เม.ย. 69',
      'พ.ค. 69',
      'มิ.ย. 69',
      'ก.ค. 69',
      'ส.ค. 69',
      'ก.ย. 69',
      'ต.ค. 69',
      'พ.ย. 69',
      'ธ.ค. 69'
    ])
  })
  it('rolls the year over in January and pads to 2 digits', () => {
    expect(monthTabName('2027-01-05')).toBe('ม.ค. 70')
    expect(monthTabName('2057-03-01')).toBe('มี.ค. 00') // BE 2600
  })
})

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })

describe('sendToSheet', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
  const payload = {
    tab: 'ก.ย. 69',
    rows: [['2026-09-27', 'milk', '=40', 'Fruits', 'Tops', 'A', 26, 'B', 14]]
  }

  it('POSTs text/plain JSON and returns the script result', async () => {
    const fetchSpy = vi.fn(async () =>
      jsonResponse({ ok: true, tab: 'ก.ย. 69', created: true, firstRow: 5, count: 1 })
    )
    vi.stubGlobal('fetch', fetchSpy)
    await expect(sendToSheet(URL, payload)).resolves.toEqual({
      tab: 'ก.ย. 69',
      created: true,
      firstRow: 5,
      count: 1
    })
    const [calledUrl, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit]
    expect(calledUrl).toBe(URL)
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>)['Content-Type']).toBe(
      'text/plain;charset=utf-8'
    )
    expect(JSON.parse(init.body as string)).toEqual(payload)
  })

  it("throws the script's own error message", async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ ok: false, error: 'No "Template" tab to copy' }))
    )
    await expect(sendToSheet(URL, payload)).rejects.toThrow('No "Template" tab to copy')
  })

  it('explains an HTML answer (script not shared with Anyone)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<!DOCTYPE html><title>Access</title>', { status: 403 }))
    )
    await expect(sendToSheet(URL, payload)).rejects.toThrow(/access: Anyone/)
  })

  it('a failed send warns to check the sheet before sending again (rows may already be written)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      })
    )
    await expect(sendToSheet(URL, payload)).rejects.toThrow(/check the sheet before sending again/)
  })

  it('explains a network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      })
    )
    await expect(sendToSheet(URL, payload)).rejects.toThrow(/Couldn't reach/)
  })

  it('times out without retrying and tells the user to check the sheet', async () => {
    vi.useFakeTimers()
    const fetchSpy = vi.fn(
      (_: string, init: RequestInit) =>
        new Promise<Response>((_, reject) =>
          init.signal!.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError'))
          )
        )
    )
    vi.stubGlobal('fetch', fetchSpy)
    const p = sendToSheet(URL, payload, 1000)
    const assertion = expect(p).rejects.toThrow(/check the sheet before sending again/)
    await vi.advanceTimersByTimeAsync(1000)
    await assertion
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })
})

describe('testSheetConnection', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('GETs the URL and returns the spreadsheet name', async () => {
    const fetchSpy = vi.fn(async () => jsonResponse({ ok: true, sheet: 'Home expenses' }))
    vi.stubGlobal('fetch', fetchSpy)
    await expect(testSheetConnection(URL)).resolves.toBe('Home expenses')
    expect((fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1]?.method ?? 'GET').toBe(
      'GET'
    )
  })
})
