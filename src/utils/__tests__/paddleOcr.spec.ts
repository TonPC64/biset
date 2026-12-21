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
})
