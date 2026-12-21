import { describe, it, expect } from 'vitest'
import { parseReceiptLines } from '../receiptParser'

// Lines below are real Tesseract output from Thai supermarket receipts
describe('parseReceiptLines', () => {
  it('parses a clean inline item and strips the quantity prefix', () => {
    expect(parseReceiptLines('1 โฮเด็งลูกขิ้นหมู               45.00')).toEqual([
      { name: 'โฮเด็งลูกขิ้นหมู', price: 45 }
    ])
  })

  it('accepts a space where OCR dropped the decimal point', () => {
    expect(parseReceiptLines('1.000 บูลาข่งอ๊อกลาง            75 00 N')).toEqual([
      { name: 'บูลาข่งอ๊อกลาง', price: 75 }
    ])
  })

  it('ignores trailing OCR junk after the price', () => {
    expect(parseReceiptLines('0.424 ทุเรียน                292 56 !')).toEqual([
      { name: 'ทุเรียน', price: 292.56 }
    ])
  })

  it('reads dot-matrix zeros misread as C or O in the price', () => {
    expect(parseReceiptLines('1 เลป์ร็อแขงเชื๊ด        31.0C\n1 ลอรี่         35.O0 P')).toEqual([
      { name: 'เลป์ร็อแขงเชื๊ด', price: 31 },
      { name: 'ลอรี่', price: 35 }
    ])
  })

  it('does not turn misread weight lines into items', () => {
    const text =
      '#WRFสันคอหมู             99.25\n1.0008 (wu. 0.546/หน่าย)\n4หอมแขก กกุละ           6.50'
    expect(parseReceiptLines(text).map((i) => i.price)).toEqual([99.25, 6.5])
  })

  it('still applies a discount line to the previous item', () => {
    expect(parseReceiptLines('1 นมสด   45.00\nลด นมสด   -5.00')).toEqual([
      { name: 'นมสด', price: 40 }
    ])
  })
})
