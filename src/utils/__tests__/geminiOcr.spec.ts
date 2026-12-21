import { describe, it, expect } from 'vitest'
import { parseGeminiJson, parseGeminiScanResult, weekOfMonth } from '../geminiOcr'

describe('weekOfMonth', () => {
  it('maps calendar days 1..31 to week1..week5', () => {
    expect(weekOfMonth('2026-12-01')).toBe('week1')
    expect(weekOfMonth('2026-12-05')).toBe('week1')
    expect(weekOfMonth('2026-12-07')).toBe('week1')
    expect(weekOfMonth('2026-12-08')).toBe('week2')
    expect(weekOfMonth('2026-12-12')).toBe('week2')
    expect(weekOfMonth('2026-12-19')).toBe('week3')
    expect(weekOfMonth('2026-12-25')).toBe('week4')
    expect(weekOfMonth('2026-12-30')).toBe('week5')
  })

  it('returns null for invalid or empty dates', () => {
    expect(weekOfMonth(null)).toBeNull()
    expect(weekOfMonth('')).toBeNull()
    expect(weekOfMonth('2026-02-30')).toBeNull()
    expect(weekOfMonth('19/12/2026')).toBeNull()
  })
})

describe('parseGeminiScanResult', () => {
  it('parses metadata, maps "weekly" using the receipt date, and strips markdown fences', () => {
    const raw = `\`\`\`json
{
  "date": "2026-12-19",
  "store": "gowholesale",
  "items": [
    { "name": "อกไก่ลอกหนัง", "price": 83.75, "type": "weekly" },
    { "name": "มะนาวแป้น", "price": 45, "type": "ingredients" },
    { "name": "FZ_สตรอว์เบอร์รี", "price": 59, "type": "frozen" },
    { "name": "Mystery", "price": 10, "type": "invalid_key" }
  ]
}
\`\`\``

    expect(parseGeminiScanResult(raw)).toEqual({
      date: '2026-12-19',
      store: 'gowholesale',
      week: 'week3',
      items: [
        { name: 'อกไก่ลอกหนัง', price: 83.75, type: 'week3' },
        { name: 'มะนาวแป้น', price: 45, type: 'ingredients' },
        { name: 'FZ_สตรอว์เบอร์รี', price: 59, type: 'frozen' },
        { name: 'Mystery', price: 10, type: null }
      ]
    })
  })

  it('drops invalid store/date cleanly and maps weekly to null when date is missing', () => {
    const raw = JSON.stringify({
      date: 'not-a-date',
      store: 'unknown_store',
      items: [{ name: 'Chicken', price: 100, type: 'weekly' }]
    })

    expect(parseGeminiScanResult(raw)).toEqual({
      date: null,
      store: null,
      week: null,
      items: [{ name: 'Chicken', price: 100, type: null }]
    })
  })

  it('remains backwards compatible with legacy bare-array JSON', () => {
    const raw = '[{"name":"นมโอเลี้ยง","price":40},{"name":"ข้าวสาร","price":189}]'
    expect(parseGeminiJson(raw)).toEqual([
      { name: 'นมโอเลี้ยง', price: 40, type: null },
      { name: 'ข้าวสาร', price: 189, type: null }
    ])
  })
})
