import { describe, it, expect } from 'vitest'
import { formatPaddleLines } from '../paddleOcr'

describe('formatPaddleLines', () => {
  it('joins tokens on each detected line with spaces and skips blank entries', () => {
    const out = formatPaddleLines({
      text: 'fallback',
      lines: [
        [
          { text: 'หอมมะลิใหม่หงษ์ทอง', confidence: 0.99, box: { x: 0, y: 0, width: 100, height: 20 } },
          { text: '239.00', confidence: 0.99, box: { x: 200, y: 0, width: 50, height: 20 } }
        ],
        [{ text: '  ', confidence: 0.1, box: { x: 0, y: 30, width: 10, height: 10 } }],
        [{ text: 'Total 239.00', confidence: 0.98, box: { x: 0, y: 50, width: 120, height: 20 } }]
      ]
    })
    expect(out).toBe('หอมมะลิใหม่หงษ์ทอง 239.00\nTotal 239.00')
  })

  it('falls back to raw text when lines array is empty', () => {
    expect(formatPaddleLines({ text: 'raw line', lines: [] })).toBe('raw line')
  })

  it('drops barcode/qty tokens sharing a line with a real item name and sorts left-to-right', () => {
    const out = formatPaddleLines({
      text: '',
      lines: [
        [
          { text: '19.00', confidence: 0.99, box: { x: 980, y: 1018, width: 110, height: 49 } },
          { text: '(2000100079881)N', confidence: 0.95, box: { x: 255, y: 1031, width: 300, height: 49 } },
          { text: '(1*19.00)', confidence: 0.95, box: { x: 560, y: 1031, width: 150, height: 49 } },
          { text: 'ใบกะเพราแดง แพ็คละ', confidence: 0.98, box: { x: 263, y: 1001, width: 333, height: 48 } }
        ]
      ]
    })
    expect(out).toBe('ใบกะเพราแดง แพ็คละ 19.00')
  })
})
