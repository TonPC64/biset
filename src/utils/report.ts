import type { Person } from './peopleSettings'
import type { Option } from './options'
import type { SheetRow } from './sheetSync'

export interface ReportItem {
  name: string
  type: string | null
  price: number | null
}

export interface PriceMember {
  name: string
  price: number
}

export interface Report {
  key: string
  value: string
  price: string
  priceSum: number
  priceMembers: PriceMember[]
}

/** Group items by category type, calculate each person's share, and assign rounding remainder to payer. */
export function computeReports(
  items: ReportItem[],
  people: Person[],
  payer: number | null,
  typeOrder: Option[]
): Report[] {
  const groups: Record<string, Report> = {}

  for (const item of items) {
    if (!item.type) continue
    if (!item.price) continue

    const key = item.type
    if (!groups[key]) {
      groups[key] = {
        key,
        value: '',
        price: '=',
        priceSum: 0,
        priceMembers: []
      }
    }

    if (groups[key].value !== '') groups[key].value += ' '
    if (groups[key].price !== '=' && item.price >= 0) groups[key].price += '+'

    groups[key].value += item.name
    groups[key].price += item.price
    groups[key].priceSum += item.price
    const priceSum = groups[key].priceSum

    if (payer !== null && people[payer]) {
      const priceMembers = people.map((mem, i) => ({
        name: mem.name,
        price: payer !== i ? Math.round((priceSum * mem.percentage) / 100) : 0
      }))
      const othersTotal = priceMembers.reduce((sum, curr) => sum + curr.price, 0)
      priceMembers[payer] = {
        name: people[payer].name,
        price: priceSum - othersTotal
      }
      groups[key].priceMembers = priceMembers
    }
  }

  const orderIndex = new Map(typeOrder.map((t, i) => [t.value, i]))
  return Object.values(groups).sort((a, b) => {
    const ai = orderIndex.get(a.key) ?? Number.MAX_SAFE_INTEGER
    const bi = orderIndex.get(b.key) ?? Number.MAX_SAFE_INTEGER
    return ai - bi
  })
}

export function formatReportDate(isoDate: string): string {
  if (!isoDate) return ''
  return new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    calendar: 'gregory'
  }).format(new Date(`${isoDate}T00:00:00`))
}

/** One row per category: date (first row only, ISO), lists, price formula, category, store, then name/amount per person */
export function buildReportRows(
  reports: Report[],
  opts: { billDate: string; storeText: string; typeText: (key: string) => string }
): SheetRow[] {
  return reports.map((r, i) => [
    i === 0 ? opts.billDate : '',
    r.value,
    r.price,
    opts.typeText(r.key),
    opts.storeText,
    ...r.priceMembers.flatMap((m) => [m.name, m.price])
  ])
}

/** Tab-separated text for pasting into Sheets/Excel; the date is formatted for display */
export function toClipboardText(rows: SheetRow[], formatDate: (iso: string) => string): string {
  return rows
    .map((row, i) =>
      row.map((v, c) => (i === 0 && c === 0 ? formatDate(String(v)) : String(v))).join('\t')
    )
    .join('\n')
}
