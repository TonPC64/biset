import { describe, it, expect } from 'vitest'
import { classifyItem, detectPrintedTotal, detectReceiptDate, detectStore } from '../receiptClassifier'
import { parseReceipt } from '../receiptParser'

describe('detectStore', () => {
  it('recognizes Thai and English store headers', () => {
    expect(detectStore('Tops Rangsit\nTel.02-958-0885')).toBe('tops')
    expect(detectStore('Central Food Wholesales Limited\nRangsit Branch')).toBe('gowholesale')
    expect(detectStore('IKANO (THAILAND) LIMITED\nBranch No. 00005')).toBe('ikea')
    expect(detectStore('BigC Supercenter')).toBe('bigc')
    expect(detectStore('Random Local Shop')).toBeNull()
  })
})

describe('detectReceiptDate', () => {
  it('parses DD.MM.YYYY, DD-MM-YYYY, DD/MM/YY, and Buddhist-era years', () => {
    expect(detectReceiptDate('05.12.2026 20:15')).toBe('2026-12-05')
    expect(detectReceiptDate('วันที่ 19-12-2026 เวลา 20:08')).toBe('2026-12-19')
    expect(detectReceiptDate('Date: 10/12/26 5:25')).toBe('2026-12-10')
    expect(detectReceiptDate('วันที่ 10/12/69')).toBe('2026-12-10')
    expect(detectReceiptDate('วันที่ 10/12/2569')).toBe('2026-12-10')
    expect(detectReceiptDate('Invalid 32/13/2026')).toBeNull()
  })
})

describe('detectPrintedTotal', () => {
  it('ignores Subtotal and parses formatted Total amounts', () => {
    expect(detectPrintedTotal('Sub Total 1,876.00\nTotal 1,817.00')).toBe(1817)
    expect(detectPrintedTotal('Total 1,054')).toBe(1054)
    expect(detectPrintedTotal('Total 1.054.00')).toBe(1054)
    expect(detectPrintedTotal('Total 621.50\nMAST 522440')).toBe(621.5)
    expect(detectPrintedTotal('No total here')).toBeNull()
  })
})

describe('classifyItem', () => {
  it('classifies Thai and English items and maps weekly items to weekN', () => {
    expect(classifyItem('FZ สตรอว์เบอร์รี', 'week3')).toBe('frozen')
    expect(classifyItem('ลอรีเอะ 25ซม', 'week2')).toBe('personal')
    expect(classifyItem('ถุงขยะม้วน', 'week1')).toBe('household')
    expect(classifyItem('สับปะรดศรีราชา', 'week1')).toBe('fruits')
    expect(classifyItem('ลินด์ดาร์กช็อกโก', 'week2')).toBe('snack_drink')
    expect(classifyItem('หอยลายอบกรอบกระเทียม', 'week1')).toBe('snack_drink')
    expect(classifyItem('มามาต้มยำกุ้งข้น', 'week1')).toBe('ingredients')
    expect(classifyItem('หอมมะลิใหม่หงษ์ทอง', 'week3')).toBe('ingredients')
    expect(classifyItem('อกไก่ลอกหนัง', 'week3')).toBe('week3')
    expect(classifyItem('เบทาโกรหมูบะช่อ', 'week1')).toBe('week1')
    expect(classifyItem('Unknown Item', 'week1')).toBeNull()
  })
})

describe('parseReceipt', () => {
  it('extracts metadata, applies discounts, auto-classifies categories, and checks the total', () => {
    const sample = `
Tops Rangsit
05.12.2026 20:15 Rcpt 001 - 050068
1 เดอะลาฟวิ่งชีส 165.00
1 เดอะลาฟวิ่งชีส 165.00 P
BOGO -165.00
1 มามาต้มยำกุ้งข้น 7.00
1 เบทาโกรหมูบะช่อ 39.00
CPN3 - BHT -18.50
1 ถุงขยะ 39.00 P
Mix&Match -9.00
Total 222.50
`
    const res = parseReceipt(sample)
    expect(res.store).toBe('tops')
    expect(res.date).toBe('2026-12-05')
    expect(res.week).toBe('week1')
    expect(res.printedTotal).toBe(222.5)
    expect(res.itemsTotal).toBe(222.5)
    expect(res.totalMatches).toBe(true)
    expect(res.items).toEqual([
      { name: 'เดอะลาฟวิ่งชีส', price: 165, type: 'snack_drink' },
      { name: 'มามาต้มยำกุ้งข้น', price: 7, type: 'ingredients' },
      { name: 'เบทาโกรหมูบะช่อ', price: 20.5, type: 'week1' },
      { name: 'ถุงขยะ', price: 30, type: 'household' }
    ])
  })

  it('parses Go Wholesale multi-line barcode/weight receipts with missing closing parens', () => {
    const sample = `
Tel 02-0788003
วันที่ 19-12-2026 เวลา 20:08
หอมมะลิใหม่หงษ์ทอง5กก
(8850443200051)N (1 * 239.00) 239.
มะนาวแป้น แพ็ค10ลูก
(2000100081143)N (1 * 45.00) 45.00
คอหมูย่าง กก.ละ
(210379000138750005104)N
(0.510 * 272.00 13875
กะหล่ำปลี กก.ละ
(215236000016500006582)N
16.50 ต อ
Total 1,054
WAST 000522440XXXXXX5436L 1054.00
`
    const res = parseReceipt(sample)
    expect(res.store).toBe('gowholesale')
    expect(res.date).toBe('2026-12-19')
    expect(res.week).toBe('week3')
    expect(res.printedTotal).toBe(1054)
    expect(res.items).toEqual([
      { name: 'หอมมะลิใหม่หงษ์ทอง5กก', price: 239, type: 'ingredients' },
      { name: 'มะนาวแป้น แพ็ค10ลูก', price: 45, type: 'ingredients' },
      { name: 'คอหมูย่าง กก.ละ', price: 138.72, type: 'week3' },
      { name: 'กะหล่ำปลี กก.ละ', price: 16.5, type: 'week3' }
    ])
  })

  it('cleans noisy prefixes/suffixes and preserves name when weight line is garbled', () => {
    const sample = `
วันที่ 19-12-2026
ลด ปลาคทินทรีตัดชิ้น6 209.50
FZ สตรคว์เบอร์รี 9.00 Sold 59.00
%. ผักชีฝรั่ง แพ็คละ 00 19.00
กะหล่ำปลี กก.ละ
(0.658 ° ชา 0
16.50
`
    expect(parseReceipt(sample).items).toEqual([
      { name: 'ปลาคทินทรีตัดชิ้น6', price: 209.5, type: 'week3' },
      { name: 'FZ สตรคว์เบอร์รี', price: 59, type: 'frozen' },
      { name: 'ผักชีฝรั่ง แพ็คละ', price: 19, type: 'week3' },
      { name: 'กะหล่ำปลี กก.ละ', price: 16.5, type: 'week3' }
    ])
  })

  it('does not treat a positive "ลด_" item line as a discount against the previous item', () => {
    const sample = `
วันที่ 19-12-2026
หอมมะลีใหม่หงษทอง5กก 239.00
ลด_ปลาอินทรีตัดชิ้น6 209.50
Total 1.054.00
`
    const res = parseReceipt(sample)
    expect(res.printedTotal).toBe(1054)
    expect(res.items).toEqual([
      { name: 'หอมมะลีใหม่หงษทอง5กก', price: 239, type: 'ingredients' },
      { name: 'ปลาอินทรีตัดชิ้น6', price: 209.5, type: 'week3' }
    ])
  })
})
