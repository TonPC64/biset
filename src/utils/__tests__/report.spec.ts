import { describe, it, expect } from 'vitest'
import { buildReportRows, computeReports, formatReportDate, toClipboardText, type Report } from '../report'
import { TYPES } from '../options'

const reports: Report[] = [
  {
    key: 'week1',
    value: 'milk rice',
    price: '=40+189.5',
    priceSum: 229.5,
    priceMembers: [
      { name: 'Ton', price: 149.5 },
      { name: 'Amm', price: 80 }
    ]
  },
  {
    key: 'fruits',
    value: 'mango',
    price: '=12.5',
    priceSum: 12.5,
    priceMembers: [
      { name: 'Ton', price: 8.5 },
      { name: 'Amm', price: 4 }
    ]
  }
]
const opts = {
  billDate: '2026-09-27',
  storeText: 'Tops',
  typeText: (k: string) => ({ week1: 'Weekly Meal 1st', fruits: 'Fruits' })[k] ?? ''
}
// Same Intl call Biset.vue uses for Copy today
const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    calendar: 'gregory'
  }).format(new Date(`${iso}T00:00:00`))

describe('buildReportRows', () => {
  it('puts the ISO bill date on the first row only, then lists, formula, category, store, people', () => {
    expect(buildReportRows(reports, opts)).toEqual([
      ['2026-09-27', 'milk rice', '=40+189.5', 'Weekly Meal 1st', 'Tops', 'Ton', 149.5, 'Amm', 80],
      ['', 'mango', '=12.5', 'Fruits', 'Tops', 'Ton', 8.5, 'Amm', 4]
    ])
  })
})

describe('toClipboardText', () => {
  it('matches the tab-separated text Copy produced before this change', () => {
    expect(toClipboardText(buildReportRows(reports, opts), formatDate)).toBe(
      `${formatDate('2026-09-27')}\tmilk rice\t=40+189.5\tWeekly Meal 1st\tTops\tTon\t149.5\tAmm\t80\n` +
        '\tmango\t=12.5\tFruits\tTops\tTon\t8.5\tAmm\t4'
    )
  })
})

describe('computeReports', () => {
  it('groups items by category, orders by TYPES, and assigns rounding remainder to payer', () => {
    const result = computeReports(
      [
        { name: 'mango', type: 'fruits', price: 12.5 },
        { name: 'milk', type: 'week1', price: 40 },
        { name: 'rice', type: 'week1', price: 189.5 },
        { name: 'ignored-no-type', type: null, price: 99 },
        { name: 'ignored-zero', type: 'week1', price: 0 }
      ],
      [
        { name: 'Ton', percentage: 65 },
        { name: 'Amm', percentage: 35 }
      ],
      0,
      TYPES
    )

    expect(result).toEqual(reports)
  })

  it('formats ISO date identically to Biset.vue', () => {
    expect(formatReportDate('2026-09-27')).toBe(formatDate('2026-09-27'))
    expect(formatReportDate('')).toBe('')
  })
})
