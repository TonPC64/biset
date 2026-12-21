export interface ScannedItem {
  name: string
  price: number
  type?: string | null
}

const SKIP_PATTERNS = [
  /Total/i,
  /\bVat\b/i,
  /MAST\s/i,
  /TIC#/i,
  /NP_/i,
  /Rcpt\s/i,
  /POS PERMIT/i,
  /TAX INVOICE/i,
  /Tel\./i,
  /\*{3,}/,
  /#Every/i,
  /Version/i,
  /\bDate\b/i,
  /Store Code/i,
  /Transaction/i,
  /\bType\b/i,
  /\bUPC\b/i,
  /Sale Subtotal/i,
  /Rounding/i,
  /Payment/i,
  /Amount:/i,
  /ขอบคุณ/i,
  /Cashier:/i,
  /^ลูกค้า/i,
  /^คะแนน/i,
  /^RECEIPT/i,
  /\/PCS/i,
  /\/หน่วย/i,
  /\/กก/i, // unit-price lines e.g. "2.000g 38.00/PCS"
  /^[\s/|\\]+กก\s/ // stray "/ กก   39.25" unit lines
]

// Price as Tesseract reads it: "75.00", or "75 00" (lost decimal point), "31.0C" (dot-matrix 0 read as C/O),
// optionally followed by the N/P flag and stray OCR junk
const PRICE = String.raw`(\d{1,6})[.,\s]([\dCcOo]{2})\s*[NP]?[\s!|.,:;'"]*`

// Matches: "Thai name   99.00" or "1 ชื่อสินค้า 75.00 N"
// Requires at least one Thai character in the name part to filter garbage
const INLINE_ITEM_RE = new RegExp(String.raw`^(.+?)\s+${PRICE}$`)
const PRICE_ONLY_RE = new RegExp(String.raw`^${PRICE}$`)

function toPrice(int: string, frac: string): number {
  return parseFloat(`${int}.${frac.replace(/[CcOo]/g, '0')}`)
}
const HAS_THAI = /[฀-๿]/

// Matches: "ลด ชื่อสินค้า    -38.00"
const INLINE_DISCOUNT_RE = /^ลด\s+(.+?)\s+(-?\d{1,6}\.\d{2})\s*$/

function isSkip(line: string): boolean {
  return SKIP_PATTERNS.some((p) => p.test(line))
}

function isStandalonePriceOnly(line: string): boolean {
  return PRICE_ONLY_RE.test(line.trim())
}

function isDiscountAmount(line: string): boolean {
  return /^\s*-\d{1,6}\.\d{2}\s*$/.test(line.trim())
}

function isDiscountLabel(line: string): boolean {
  return line.trim().startsWith('ลด')
}

function extractAmount(line: string): number {
  const m = line.match(/-?(\d+\.\d{2})/)
  return m ? parseFloat(m[1]) : 0
}

function stripQtyPrefix(name: string): string {
  // Remove leading qty: "1 ", "2 ", "1.000 ", "0.424g ", "1.000g (แม.0.xxx/หน่วย) "
  // Requires whitespace after number to avoid truncating "3M Tape"
  return name
    .trim()
    .replace(/^\d+\.?\d*\s+(?:(?:g|กก|ชิ้น|หน่วย)\s*)?(?:\([^)]*\))?\s*/, '')
    .trim()
}

function cleanName(raw: string): string {
  // Strip leading OCR junk characters: $, #, /, |, \
  return raw.replace(/^[\s$#/\\|]+/, '').trim()
}

function applyDiscount(
  items: ScannedItem[],
  currentPrice: number | null,
  discountAmt: number
): number | null {
  if (currentPrice !== null) return currentPrice - discountAmt
  if (items.length > 0) {
    items[items.length - 1].price =
      Math.round((items[items.length - 1].price - discountAmt) * 100) / 100
  }
  return null
}

export function parseReceiptLines(ocrText: string): ScannedItem[] {
  const lines = ocrText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
  const items: ScannedItem[] = []

  let currentName: string | null = null
  let currentPrice: number | null = null
  let awaitingDiscount = false

  const flush = () => {
    if (currentName && currentPrice !== null) {
      items.push({ name: currentName, price: Math.round(currentPrice * 100) / 100 })
    }
    currentName = null
    currentPrice = null
    awaitingDiscount = false
  }

  for (const line of lines) {
    if (isSkip(line)) continue

    // Inline discount: "ลด ชื่อสินค้า    -38.00"
    const inlineDiscount = line.match(INLINE_DISCOUNT_RE)
    if (inlineDiscount) {
      const discountAmt = Math.abs(parseFloat(inlineDiscount[2]))
      if (currentPrice !== null) {
        currentPrice = applyDiscount(items, currentPrice, discountAmt)!
        awaitingDiscount = false
      } else {
        applyDiscount(items, null, discountAmt)
      }
      continue
    }

    // Standalone discount label: "ลด" on its own or with amount
    if (isDiscountLabel(line) && awaitingDiscount) {
      awaitingDiscount = false
      const amt = extractAmount(line)
      if (amt > 0 && currentPrice !== null) currentPrice -= amt
      continue
    }

    // Standalone negative amount: "-38.00"
    if (isDiscountAmount(line)) {
      const amt = extractAmount(line)
      if (awaitingDiscount && currentPrice !== null) {
        awaitingDiscount = false
        currentPrice -= amt
      } else {
        applyDiscount(items, null, amt)
      }
      continue
    }

    // Inline item: "ชื่อสินค้า   99.00" (name + price on same line, must contain Thai)
    const inlineItem = line.match(INLINE_ITEM_RE)
    if (inlineItem && HAS_THAI.test(inlineItem[1])) {
      flush()
      const name = cleanName(stripQtyPrefix(inlineItem[1]))
      const price = toPrice(inlineItem[2], inlineItem[3])
      if (name.length >= 2 && price > 0) {
        currentName = name
        currentPrice = price
        awaitingDiscount = true
      }
      continue
    }

    // Standalone price only (multi-line format)
    if (isStandalonePriceOnly(line)) {
      if (currentName !== null) {
        const m = line.trim().match(PRICE_ONLY_RE)!
        currentPrice = toPrice(m[1], m[2])
        awaitingDiscount = true
      }
      continue
    }

    // Name-only line — flush previous, start new
    flush()
    const name = cleanName(stripQtyPrefix(line))
    if (name.length >= 2) {
      currentName = name
    }
  }

  flush()
  return items
}
