import { STORES, TYPES } from './options'
import type { ScannedItem } from './receiptParser'

export const GEMINI_MODEL = 'gemini-3.5-flash-lite'
export const GEMINI_KEY_STORAGE = 'biset_gemini_api_key'

export interface GeminiScanResult {
  date: string | null
  store: string | null
  week: string | null
  items: ScannedItem[]
}

const VALID_STORE_KEYS = new Set(STORES.map((s) => s.value))
const VALID_TYPE_KEYS = new Set(TYPES.map((t) => t.value))
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Map an ISO date (YYYY-MM-DD) to its weekly meal category: week1 (1-7) .. week5 (29-31). */
export function weekOfMonth(isoDate: string | null | undefined): string | null {
  if (!isoDate || !ISO_DATE_RE.test(isoDate)) return null
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null
  }
  return `week${Math.min(5, Math.ceil(d / 7))}`
}

export function getStoredGeminiKey(): string {
  return localStorage.getItem(GEMINI_KEY_STORAGE) ?? ''
}

export function saveGeminiKey(key: string): void {
  localStorage.setItem(GEMINI_KEY_STORAGE, key.trim())
}

const STORE_LIST = STORES.map((s) => `${s.value} (${s.text})`).join(', ')
const TYPE_LIST = TYPES.map((t) => `${t.value} (${t.text})`).join(', ')

export const RECEIPT_OCR_PROMPT = `You are an expert Thai grocery receipt auditor. Your job is to extract the receipt metadata and every purchased item from this receipt image with 100% price accuracy.

## Step 1 — Read receipt metadata
- date: purchase date as YYYY-MM-DD (convert Thai DD/MM/YYYY and Buddhist-era 2-digit years like 69 → 2026; use null if unreadable)
- store: pick the matching key from: ${STORE_LIST} (use "other" if none match, null if unreadable)

## Step 2 — Read every item line carefully
For each item line, read:
- The product name (Thai or English)
- The unit price printed next to or below the name
- Any discount line (ลด, BOGO, Mix&Match, CPN, discount) that applies to the item — subtract it from that item's price
- The net price = unit price − discount
- type: classify into the best key from: ${TYPE_LIST}
  - Use "weekly" for fresh meal cooking items (fresh meat, chicken, pork, beef, seafood, fresh vegetables, fresh herbs, mushrooms, noodles/tofu for the week's meals) — the app maps "weekly" to week1–week5 from the receipt date
  - Use "ingredients" for pantry staples (rice, oil, sauces, curry paste, salt, sugar, garlic, shallots, onions, dried items, eggs, canned tuna)
  - Use "frozen" for frozen foods (FZ items)
  - Use "fruits" for fresh fruits
  - Use "snack_drink" for snacks, drinks, chocolate, yogurt, biscuits, sandwiches
  - Use "household" for cleaning supplies, trash bags, laundry, kitchenware, home goods
  - Use "personal" for toiletries, hygiene, sanitary pads, personal care

## Step 3 — Cross-check against the receipt total
Sum all net prices and compare to the "Total" or "รวม" printed on the receipt.
If your sum does NOT match the printed total:
- Re-read each item price carefully — look for misread digits (e.g. 1 vs 7, 6 vs 0, 3 vs 8) and missed discounts
- Correct any misread prices until your sum matches the receipt total (≤ 1 THB rounding difference is OK)

## Step 4 — Output
Return ONLY a JSON object — no markdown fences, no explanation, nothing else:
{
  "date": "YYYY-MM-DD",
  "store": "<store key>",
  "items": [
    { "name": "<product name>", "price": <net price>, "type": "<category key or weekly>" }
  ]
}

Rules:
- price is always a positive number (net after discount)
- Omit: store header, date/time lines, cashier, VAT lines, Total line, barcode lines, NP_ lines, loyalty points, and any line that is not a purchased item
- name is the product name only: replace spaces with underscores (_), and drop any size, weight, volume, or count unit (e.g. 5kg, 500g, 1L, 330ml, x6, แพ็ค)
- Do NOT include rounding adjustments or VAT as separate items`

// Convert a data URL or object URL to base64 inline data
async function toBase64(src: string): Promise<{ data: string; mimeType: string }> {
  if (src.startsWith('data:')) {
    const [meta, data] = src.split(',')
    const mimeType = meta.split(':')[1].split(';')[0]
    return { data, mimeType }
  }
  const res = await fetch(src)
  const blob = await res.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const dataUrl = e.target!.result as string
      const [meta, data] = dataUrl.split(',')
      const mimeType = meta.split(':')[1].split(';')[0]
      resolve({ data, mimeType })
    }
    reader.onerror = () => reject(new Error('Failed to read blob'))
    reader.readAsDataURL(blob)
  })
}

function normalizeType(raw: unknown, week: string | null): string | null {
  if (typeof raw !== 'string') return null
  const key = raw.trim().toLowerCase()
  if (key === 'weekly') return week
  return VALID_TYPE_KEYS.has(key) ? key : null
}

function normalizeStore(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const key = raw.trim().toLowerCase()
  return VALID_STORE_KEYS.has(key) ? key : null
}

function normalizeItems(raw: unknown, week: string | null): ScannedItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter(
      (i): i is { name: unknown; price: unknown; type?: unknown } =>
        Boolean(i) && typeof i === 'object' && Boolean((i as { name?: unknown }).name) && typeof (i as { price?: unknown }).price === 'number'
    )
    .map((i) => ({
      name: String(i.name).trim(),
      price: Number(i.price),
      type: normalizeType(i.type, week)
    }))
}

export function parseGeminiScanResult(text: string): GeminiScanResult {
  const json = text
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim()

  const parsed: unknown = JSON.parse(json)

  // Legacy bare-array response support
  if (Array.isArray(parsed)) {
    return { date: null, store: null, week: null, items: normalizeItems(parsed, null) }
  }

  if (!parsed || typeof parsed !== 'object') {
    return { date: null, store: null, week: null, items: [] }
  }

  const obj = parsed as Record<string, unknown>
  const rawDate = typeof obj.date === 'string' ? obj.date.trim() : null
  const week = weekOfMonth(rawDate)
  const date = week ? rawDate : null
  const store = normalizeStore(obj.store)
  const items = normalizeItems(obj.items, week)

  return { date, store, week, items }
}

export function parseGeminiJson(text: string): ScannedItem[] {
  return parseGeminiScanResult(text).items
}

export async function geminiScanReceipt(imageSrc: string): Promise<GeminiScanResult> {
  const apiKey = getStoredGeminiKey()
  if (!apiKey) throw new Error('NO_KEY')

  const { data, mimeType } = await toBase64(imageSrc)

  const { GoogleGenerativeAI } = await import('@google/generative-ai')
  const genAI = new GoogleGenerativeAI(apiKey)
  const model = genAI.getGenerativeModel({ model: GEMINI_MODEL })

  const result = await model.generateContent([
    RECEIPT_OCR_PROMPT,
    { inlineData: { data, mimeType } }
  ])

  return parseGeminiScanResult(result.response.text())
}

export async function geminiOcrReceipt(imageSrc: string): Promise<ScannedItem[]> {
  return (await geminiScanReceipt(imageSrc)).items
}
