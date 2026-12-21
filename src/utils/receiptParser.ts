import { classifyItem, detectReceiptMetadata } from './receiptClassifier'

export interface ScannedItem {
  name: string
  price: number
  type?: string | null
}

export interface ParsedReceipt {
  date: string | null
  store: string | null
  week: string | null
  printedTotal: number | null
  itemsTotal: number
  totalMatches: boolean | null
  items: ScannedItem[]
}

const SKIP_PATTERNS = [
  /\bTotal\b/i,
  /Sub\s*Total|SUB\s*TO/i,
  /\bVat\b|VATABLE|VAT INCLUDED/i,
  /\b[MW]AST\b|0{3,}5224/i,
  /Mastercard/i,
  /Credit\/Debit/i,
  /BAY\s*-/i,
  /TIC#/i,
  /NP_/i,
  /Rcpt\s/i,
  /\bTP\s+\d/i,
  /POS PERMIT/i,
  /POS ID|POS\s*\d/i,
  /TAX INVOICE|TAX ID|OICE\(ABB\)/i,
  /Tel\.|\bTel\s*\d/i,
  /\*{3,}/,
  /#Every/i,
  /Version/i,
  /\bDate\b|วันที่|วันท\b/i,
  /เวลา\s*\d{1,2}:\d{2}/,
  /Store Code|StoreNo/i,
  /Transaction/i,
  /\bType\b/i,
  /\bUPC\b/i,
  /Item No\./i,
  /Slip:/i,
  /PID:/i,
  /Staff:/i,
  /Till no/i,
  /Sale Subtotal/i,
  /Rounding/i,
  /Payment/i,
  /Amount:/i,
  /ขอบคุณ/i,
  /Cashier/i,
  /^ลูกค้า/i,
  /^คะแนน/i,
  /^ประหยัดวันนี้/i,
  /^เลขที่ใบเสร็จ|^ขทเบเสริจ/i,
  /^เลขสมาชิก/i,
  /^The\s*1/i,
  /^ตรวจแล้ว/i,
  /^ทอน\b/i,
  /ม[ูุ]?ลค่าสินค้ารวม/i,
  /^Normal Sales/i,
  /Paint\s*100|Point\s*=\s*100/i,
  /เครื่องดื่มแอลกอฮอล์|สูตรต่อเนื่อง|โปรโมชั่?น|คูปอง/i,
  /^RECEIPT/i,
  /\/PCS/i,
  /\/หน่วย/i,
  /\/กก/i, // unit-price lines e.g. "2.000g 38.00/PCS"
  /^[\s/|\\]+กก\s/ // stray "/ กก   39.25" unit lines
]

// Matches Go Wholesale barcode/weight line, e.g. "(2000100081143)N (1 * 45.00)  45.00"
// or "(0.510 * 272.00)  138.75" (OCR may read "*" as °, ", or x)
const BARCODE_LINE_RE = /^\s*\S{0,8}\s*\(\s*\d[\d\s]{7,22}\s*\)\s*[NPTVAผพ]?/
const QTY_TIMES_PRICE_RE = /\(\s*(\d+(?:\.\d+)?)\s*[*x×°"']\s*(\d+(?:\.\d{2})?)\s*\)?/
// Also catch garbled weight lines like "(0.658 ° ชา 0" so they never overwrite the item name above
const WEIGHT_LINE_PREFIX_RE = /^\s*\(\s*\d+\.\d{2,3}\s*[*x×°"']/
const HAS_LONG_DIGITS = /\d{9,}/
// Matches a decimal price anywhere near the end of a barcode/weight line (tolerating trailing OCR junk)
const TRAILING_DECIMAL_RE = /(\d{1,5})[.,](\d{2})\b/g

// Price as Tesseract reads it: "75.00", or "75 00" (lost decimal point), "31.0C" (dot-matrix 0 read as C/O),
// optionally followed by the N/P/T/V/A tax flag and stray OCR junk
const PRICE = String.raw`(\d{1,6})[.,\s]([\dCcOo]{2})\s*[NPTVA]?[\s!|.,:;'"]*`

// Matches: "Thai name   99.00" or "1 ชื่อสินค้า 75.00 N"
// Requires at least one Thai character in the name part to filter garbage
const INLINE_ITEM_RE = new RegExp(String.raw`^(.+?)\s+${PRICE}$`)
const PRICE_ONLY_RE = new RegExp(String.raw`^${PRICE}$`)

function extractBarcodeLinePrice(line: string): number | null {
  const qm = line.match(QTY_TIMES_PRICE_RE)
  // 1. Prefer an explicit decimal price printed strictly AFTER the "(qty * unit)" expression
  const searchArea = qm
    ? line.slice((qm.index ?? 0) + qm[0].length)
    : line.includes(')')
      ? line.slice(line.lastIndexOf(')') + 1)
      : line
  const matches = [...searchArea.matchAll(TRAILING_DECIMAL_RE)]
  if (matches.length > 0) {
    const last = matches[matches.length - 1]
    const v = parseFloat(`${last[1]}.${last[2]}`)
    if (Number.isFinite(v) && v > 0 && v < 100_000) return v
  }
  // 2. Fall back to computing qty * unitPrice from "(0.510 * 272.00)" when the right column is missing/garbled
  if (qm) {
    const qty = parseFloat(qm[1])
    const unit = parseFloat(qm[2])
    const computed = Math.round(qty * unit * 100) / 100
    if (Number.isFinite(computed) && computed > 0 && computed < 100_000) return computed
  }
  // 3. Handle trailing "59." or "239." (missing 00 after dot)
  const intDot = searchArea.match(/(\d{1,5})\.(?:\s|$)/)
  if (intDot) {
    const v = parseFloat(intDot[1])
    if (Number.isFinite(v) && v > 0) return v
  }
  return null
}

function isBarcodeOrMetaNoise(line: string): boolean {
  return (
    BARCODE_LINE_RE.test(line) ||
    QTY_TIMES_PRICE_RE.test(line) ||
    WEIGHT_LINE_PREFIX_RE.test(line) ||
    HAS_LONG_DIGITS.test(line)
  )
}

function cleanProductName(raw: string): string {
  // Strip leading OCR junk / "ลด" prefix and stray trailing price/paren artifacts
  return raw
    .replace(/^[\s$#/\\|"'.,;:!?*()\-–—%]+/, '')
    .replace(/^(?:ลด[_ ]+)/, '')
    .replace(/\s+\d+\.\d{2}(?:\s+.*)?$/, '')
    .replace(/\s+\(\s*\d*$/, '')
    .replace(/\s+(?:00|[|\\/]+)$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function toPrice(int: string, frac: string): number {
  return parseFloat(`${int}.${frac.replace(/[CcOo]/g, '0')}`)
}
const HAS_THAI = /[฀-๿]/

// Matches: "ลด ชื่อสินค้า    -38.00" or "BOGO   -165.00" or "Mix&Match  -9.00" or "CPN3 - BHT  -18.50"
const INLINE_DISCOUNT_RE =
  /^(?:ลด|bogo|mix\s*&\s*match|cpn\S*|2?discount\S*)\b.*?\s+(-\d{1,6}\.\d{2})\s*$/i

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

    // Inline discount: "ลด ชื่อสินค้า    -38.00", "BOGO -165.00", "Mix&Match -9.00", "CPN3 - BHT -18.50"
    const inlineDiscount = line.match(INLINE_DISCOUNT_RE)
    if (inlineDiscount) {
      const discountAmt = Math.abs(parseFloat(inlineDiscount[1]))
      if (currentPrice !== null) {
        currentPrice = applyDiscount(items, currentPrice, discountAmt)!
        awaitingDiscount = false
      } else {
        applyDiscount(items, null, discountAmt)
      }
      continue
    }

    // Standalone discount label: "ลด" on its own or with a negative amount (never "ลด_ปลาอินทรี 209.50" item names)
    if (
      isDiscountLabel(line) &&
      awaitingDiscount &&
      !line.trim().startsWith('ลด_') &&
      !INLINE_ITEM_RE.test(line)
    ) {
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

    // Go Wholesale barcode / qty*unit line: keep previous currentName and attach the extracted price
    if (isBarcodeOrMetaNoise(line)) {
      if (currentName !== null) {
        const bp = extractBarcodeLinePrice(line)
        if (bp !== null) {
          currentPrice = bp
          awaitingDiscount = true
        }
      }
      continue
    }

    // Inline item: "ชื่อสินค้า   99.00" (name + price on same line, must contain Thai)
    const inlineItem = line.match(INLINE_ITEM_RE)
    if (inlineItem && HAS_THAI.test(inlineItem[1])) {
      flush()
      const name = cleanProductName(cleanName(stripQtyPrefix(inlineItem[1])))
      const price = toPrice(inlineItem[2], inlineItem[3])
      if (name.length >= 2 && price > 0) {
        currentName = name
        currentPrice = price
        awaitingDiscount = true
      }
      continue
    }

    // Standalone price only (multi-line format — also allow trailing OCR junk after price)
    if (isStandalonePriceOnly(line)) {
      if (currentName !== null) {
        const m = line.trim().match(PRICE_ONLY_RE)!
        currentPrice = toPrice(m[1], m[2])
        awaitingDiscount = true
      }
      continue
    }

    // Standalone price line with trailing junk, e.g. "16.50        ต อ"
    if (currentName !== null && currentPrice === null) {
      const loose = line.match(/^\s*[*|•"'`]*\s*(\d{1,5})[.,](\d{2})(?:\s|$)/)
      if (loose) {
        const price = parseFloat(`${loose[1]}.${loose[2]}`)
        if (price > 0) {
          currentPrice = price
          awaitingDiscount = true
          continue
        }
      }
    }

    // Name-only line — flush previous, start new (skip pure punctuation / single-char OCR noise)
    const cleaned = cleanProductName(cleanName(stripQtyPrefix(line)))
    if (cleaned.length >= 3 && (HAS_THAI.test(cleaned) || /[A-Za-z]{3,}/.test(cleaned))) {
      flush()
      currentName = cleaned
    }
  }

  flush()
  return items
}

/**
 * Smart offline receipt parser: extracts metadata (date, store, week, printed total),
 * parses line items with discounts, auto-classifies each item's category, and checks the sum.
 */
export function parseReceipt(ocrText: string): ParsedReceipt {
  const meta = detectReceiptMetadata(ocrText)
  const items = parseReceiptLines(ocrText)
    .filter((item) => item.price > 0)
    .map((item) => ({
      ...item,
      type: classifyItem(item.name, meta.week)
    }))
  const itemsTotal = Math.round(items.reduce((sum, item) => sum + item.price, 0) * 100) / 100
  const totalMatches =
    meta.printedTotal === null ? null : Math.abs(itemsTotal - meta.printedTotal) <= 1

  return {
    date: meta.date,
    store: meta.store,
    week: meta.week,
    printedTotal: meta.printedTotal,
    itemsTotal,
    totalMatches,
    items
  }
}
