export const SHEET_URL_STORAGE_KEY = 'biset_sheet_url'

const SHEET_URL_RE = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/

export function isValidSheetUrl(url: string): boolean {
  return SHEET_URL_RE.test(url.trim())
}

export function loadSheetUrl(): string | null {
  try {
    const url = localStorage.getItem(SHEET_URL_STORAGE_KEY)
    return url && isValidSheetUrl(url) ? url : null
  } catch {
    return null
  }
}

export function saveSheetUrl(url: string): void {
  try {
    localStorage.setItem(SHEET_URL_STORAGE_KEY, url.trim())
  } catch {
    // storage blocked (private mode): connection lasts for this session only
  }
}

export function clearSheetUrl(): void {
  try {
    localStorage.removeItem(SHEET_URL_STORAGE_KEY)
  } catch {
    // ignore
  }
}

// Hardcoded (not Intl) so tab names never depend on the browser's locale data
const THAI_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.'
]

/** "2026-09-27" → "ก.ย. 69" (Thai short month + last 2 digits of the Buddhist-era year) */
export function monthTabName(isoDate: string): string {
  const [year, month] = isoDate.split('-').map(Number)
  const be = String((year + 543) % 100).padStart(2, '0')
  return `${THAI_MONTHS[month - 1]} ${be}`
}

export type SheetRow = (string | number)[]

export interface SendResult {
  tab: string
  created: boolean
  firstRow: number
  count: number
}

const NOT_REACHABLE =
  "Couldn't reach your sheet script — make sure it's deployed as a Web app with access: Anyone"

// One request, never retried: a slow success followed by a retry would write rows twice.
async function callScript(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  networkMessage = NOT_REACHABLE
): Promise<Record<string, unknown>> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url.trim(), { ...init, signal: controller.signal })
    const data = await res.json().catch(() => null)
    if (!data || typeof data !== 'object') throw new Error(NOT_REACHABLE)
    if (data.ok !== true)
      throw new Error(String(data.error ?? 'The sheet script reported an error'))
    return data
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError')
      throw new Error("Google Sheet didn't answer in time — check the sheet before sending again")
    if (err instanceof TypeError) throw new Error(networkMessage)
    throw err
  } finally {
    clearTimeout(timer)
  }
}

export async function sendToSheet(
  url: string,
  payload: { tab: string; rows: SheetRow[] },
  timeoutMs = 90_000
): Promise<SendResult> {
  const data = await callScript(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // "simple" request: no CORS preflight
      body: JSON.stringify(payload)
    },
    timeoutMs,
    // the request may have reached the script before the connection dropped
    "Couldn't reach your sheet script — check the sheet before sending again, the rows may already be there. If sending never worked, make sure it's deployed with access: Anyone"
  )
  return {
    tab: String(data.tab),
    created: data.created === true,
    firstRow: Number(data.firstRow),
    count: Number(data.count)
  }
}

export async function testSheetConnection(url: string, timeoutMs = 30_000): Promise<string> {
  const data = await callScript(url, { method: 'GET' }, timeoutMs)
  return String(data.sheet ?? 'your sheet')
}
