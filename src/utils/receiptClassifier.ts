import { weekOfMonth } from './geminiOcr'

const STORE_RULES: Array<{ key: string; pattern: RegExp }> = [
  { key: 'topsonline', pattern: /tops\s*online|www\.tops\.co\.th/i },
  { key: 'bigconline', pattern: /big\s*c\s*online/i },
  { key: 'lotusonline', pattern: /lotus['’]?s?\s*online/i },
  {
    key: 'gowholesale',
    pattern: /go\s*wholesale|central\s*food\s*wholesale|02[-\s]*078\s*8003/i
  },
  { key: 'tops', pattern: /\btops\b|ท็อปส์|02[-\s]*958\s*0885/i },
  { key: 'bigc', pattern: /big\s*c|บิ๊กซี/i },
  { key: 'lotus', pattern: /lotus['’]?s?|โลตัส/i },
  { key: 'ikea', pattern: /\bikea\b|ikano\s*\(thailand\)|อิเกีย/i },
  { key: 'makro', pattern: /\bmakro\b|แม็คโคร|siam\s*makro/i },
  { key: 'maxvalue', pattern: /max\s*valu/i },
  { key: 'donki', pattern: /donki|don\s*quijote/i },
  { key: 'watson', pattern: /\bwatsons?\b|วัตสัน/i },
  { key: 'seven', pattern: /7[-\s]*eleven|cp\s*all/i },
  { key: 'homepro', pattern: /home\s*pro|โฮมโปร/i },
  { key: 'nitori', pattern: /\bnitori\b|นิโตริ/i },
  { key: 'foodland', pattern: /foodland|ฟู้ดแลนด์/i },
  { key: 'b2s', pattern: /\bb2s\b/i },
  { key: 'foodpanda', pattern: /food\s*panda/i },
  { key: 'grab', pattern: /\bgrab\b/i }
]

const DATE_RE = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/g
// Match integers with optional thousands separators (1,054 or 1,054.00 or OCR "1.054.00") or plain decimal (621.50).
// Avoid treating a thousands comma in "1,054" as a decimal point ("1.05").
const TOTAL_RE =
  /(?:^|\s)(?:grand\s*)?(?:total|รวม(?:ทั้งสิ้น|เงิน|สุทธิ)?)\s*[:.]?\s*(\d{1,3}(?:[.,]\d{3})+(?:\.\d{2})?|\d+(?:\.\d{2})?)(?=\s|$)/im

const CATEGORY_RULES: Array<{ type: string; pattern: RegExp }> = [
  // Frozen takes priority over meat/fruit keywords (e.g. "FZ สตรอว์เบอร์รี", "FZ ขาหมูเยอรมัน")
  { type: 'frozen', pattern: /(?:^|\b|_)fz[\s_]|frozen|แช่แข็ง/i },
  // Personal care & hygiene
  {
    type: 'personal',
    pattern:
      /ลอรีเอะ|ผ้าอนามัย|แชมพู|ครีมนวด|สบู่|โฟมล้างหน้า|ยาสีฟัน|แปรงสีฟัน|โรลออน|ครีมกันแดด|โลชั่น|เครื่องสำอาง|สำลี|ทิชชูเปียก|shampoo|soap|toothpaste|lotion|deodorant|sanitary|razor/i
  },
  // Household & kitchenware
  {
    type: 'household',
    pattern:
      /ถุงขยะ|ถุงหูหิ้ว|ดาวน์นี่|มาจิคลีน|ผงซักฟอก|น้ำยาปรับผ้านุ่ม|น้ำยาล้างจาน|น้ำยาถูพื้น|ซันไลต์|ไฮเตอร์|กระดาษชำระ|ทิชชู|ฟองน้ำ|ไม้ถูพื้น|ผ้าเช็ด|กล่อง|กระบะ|สเปรย์|แปรง|หม้อ|กระทะ|กะละมัง|trash|bag|detergent|cleaner|towel|bath\s*mat|bin\b|spray\s*bottle|brush|food\s*cont|box\b|pot\s*stand|laundry|soap\s*dispenser/i
  },
  // Fresh fruits
  {
    type: 'fruits',
    pattern:
      /สับปะรด|มะม่วง|แอปเปิ[ล้]|กล้วย|ส้มโอ|ทุเรียน|มังคุด|เงาะ|ลองกอง|แตงโม|เมลอน|องุ่น|สตรอว์?เบอร์รี|บลูเบอร์รี|กีวี|อะโวคาโด|แก้วมังกร|มะละกอ|ชมพู่|ลำไย|ลิ้นจี่|แอปเปิ้ล|apple|banana|mango|grape|melon|berr(?:y|ies)|pineapple|orange\b|kiwi|avocado/i
  },
  // Snacks, drinks, dairy treats, desserts
  {
    type: 'snack_drink',
    pattern:
      /ช็อกโกแลต|ช็อกโก|ดาร์กช็อก|dark\s*choc|black\s*thunder|บิสคอฟ|บิสกิต|คุกกี้|เวเฟอร์|ขนม|มันฝรั่ง|เลย์|ป๊อกกี้|โยเกิร์ต|นม(?:สด|โอเลี้ยง|ถั่วเหลือง|เปรี้ยว|อัลมอนด์|มอลต์)|เป๊ปซี่|โค้ก|สไปรท์|น้ำดื่ม|น้ำแร่|น้ำอัดลม|น้ำผลไม้|ชา(?:เขียว|เย็น|ไทย|มะนาว)|กาแฟ|เครื่องดื่ม|ชีส|แซนวิช|พิซซ่า|ไอศกรีม|หอยลายอบกรอบ|ซันชาย|ริทเทอร์|chocolate|cookie|biscuit|wafer|snack|chips|candy|yogurt|milk|juice|coffee|tea\b|soda|pepsi|coke|water|drink|pizza|sandwich|cheese|ice\s*cream/i
  },
  // Pantry ingredients, sauces, spices, rice, oil, eggs, canned goods
  {
    type: 'ingredients',
    pattern:
      /ข้าวสาร|ข้าวหอมมะลิ|หอมมะล[ิี]|น้ำปลา|ซีอิ๊ว|ซอส|น้ำจิ้ม|น้ำมัน(?:พืช|หอยนางรม|งา|มะกอก|รำข้าว)|พริกแกง|กะปิ|ปลาร้า|น้ำตาล|เกลือ|พริกไทย|ผงชูรส|รสดี|คนอร์|น้ำส้มสายชู|มายองเนส|น้ำสลัด|น้ำกระเทียม|กระเทียม|หอมแดง|หอมแขก|หอมใหญ่|พริกขี้หนู|มะนาว|แป้ง|วุ้นเส้น|ทูน่า|ปลากระป๋อง|ไข่ไก่|ไข่เป็ด|แตงกวาดอง|ขิงดอง|มาม่?า|ซัมยัง|ราเม็ง|pickled|ginger|salt|sauce|dress(?:ing)?|pepper|sugar|oil|rice|flour|egg|tuna|curry|paste|garlic|shallot|onion|lime|lemon|chili|vinegar/i
  },
  // Weekly meal cooking items (fresh meats, seafood, vegetables, herbs, mushrooms, noodles/tofu)
  {
    type: 'weekly',
    pattern:
      /หมู|ตอหมุ|คอหมู|ไก่|กไก|อกไก|เนื้อ|สเต[๊ี]ก|สเด็ก|วากิว|ปลา.{0,8}(?:อินทรี|ตัดชิ้น|ทู|แซลมอน|กะพง|ดอลลี่|นิล|ทับทิม)|กุ้ง|หมึก|ปู\b|หอย|ผัก|กะหล่ำ|กะหลํา|คะน้า|กวางตุ้ง|บุ้ง|ใบโหระพา|โหระพา|กะเพรา|สะระแหน่|ผักชี|ต้นหอม|มะเขือเทศ|แตงกวา|แครอท|บรอกโคลี|ถั่วงอก|ข้าวโพดอ่อน|เห็ด|เต้าหู้|บะหมี่|ยากิโซบะ|เส้น|ออมุก|ลูกชิ้น|ไส้กรอก|แฮม|เบคอน|pork|chicken|beef|steak|fish|salmon|shrimp|squid|mussel|clam|tofu|mushroom|noodle|soba|vegetable|herb|basil|tomato|cabbage/i
  }
]

function normalizeYear(rawYear: number): number {
  if (rawYear < 100) {
    // Thai 2-digit Buddhist-era year (e.g. 69 -> 2569 BE -> 2026 CE) vs 2-digit CE (e.g. 26 -> 2026 CE)
    return rawYear >= 40 ? 2500 + rawYear - 543 : 2000 + rawYear
  }
  if (rawYear >= 2400) return rawYear - 543
  return rawYear
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false
  const dt = new Date(Date.UTC(year, month - 1, day))
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day
}

/** Detect a Biset store key from OCR receipt header text. */
export function detectStore(ocrText: string): string | null {
  // Check top section first to avoid matching footer ads (e.g. delivery banners), then full text.
  const lines = ocrText.split('\n')
  const header = lines.slice(0, 12).join('\n')
  for (const rule of STORE_RULES) {
    if (rule.pattern.test(header)) return rule.key
  }
  for (const rule of STORE_RULES) {
    if (rule.pattern.test(ocrText)) return rule.key
  }
  return null
}

/** Detect the receipt purchase date (YYYY-MM-DD), handling Thai DD/MM/YYYY and BE years. */
export function detectReceiptDate(ocrText: string): string | null {
  DATE_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = DATE_RE.exec(ocrText)) !== null) {
    const day = Number(match[1])
    const month = Number(match[2])
    const year = normalizeYear(Number(match[3]))
    if (isValidCalendarDate(year, month, day)) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
  }
  return null
}

/** Detect the printed receipt total amount (THB), if readable. */
export function detectPrintedTotal(ocrText: string): number | null {
  // Look line-by-line preferring exact "Total" / "รวม" lines over "Subtotal"
  const lines = ocrText.split('\n').map((l) => l.trim())
  let candidate: number | null = null
  for (const line of lines) {
    if (/sub\s*total|ยอดย่อย/i.test(line)) continue
    const m = line.match(TOTAL_RE)
    if (m) {
      const raw = m[1]
      // Normalize OCR "1.054.00" (dot misread as thousands separator) -> "1054.00"
      const normalized = /^\d{1,3}(?:\.\d{3})+\.\d{2}$/.test(raw)
        ? raw.replace(/\.(?=\d{3}\.)/g, '')
        : raw.replace(/,/g, '')
      const value = parseFloat(normalized)
      if (Number.isFinite(value) && value > 0) candidate = value
    }
  }
  return candidate
}

/** Classify a product name offline into a Biset category key (mapping weekly items to weekN). */
export function classifyItem(name: string, week: string | null = null): string | null {
  const clean = name.trim()
  if (!clean) return null
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(clean)) {
      return rule.type === 'weekly' ? week : rule.type
    }
  }
  return null
}

/** Helper combining date detection + weekOfMonth. */
export function detectReceiptMetadata(ocrText: string): {
  date: string | null
  store: string | null
  week: string | null
  printedTotal: number | null
} {
  const date = detectReceiptDate(ocrText)
  const week = weekOfMonth(date)
  return {
    date,
    store: detectStore(ocrText),
    week,
    printedTotal: detectPrintedTotal(ocrText)
  }
}
