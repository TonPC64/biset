import { describe, it, expect } from 'vitest'
import { computeOcrDimensions } from '../ocrPreprocess'

describe('computeOcrDimensions', () => {
  it('upscales small receipt crops up to 2x without exceeding minWidth', () => {
    expect(computeOcrDimensions(800, 1200)).toEqual({ width: 1200, height: 1800 })
    expect(computeOcrDimensions(500, 800)).toEqual({ width: 1000, height: 1600 })
  })

  it('caps large portrait photos within maxWidth, maxHeight, and 4 MP for mobile Safari safety', () => {
    const res = computeOcrDimensions(3024, 4032)
    expect(res.width).toBeLessThanOrEqual(1800)
    expect(res.height).toBeLessThanOrEqual(2600)
    expect(res.width * res.height).toBeLessThanOrEqual(4_000_000)

    const tall = computeOcrDimensions(1500, 8000)
    expect(tall.height).toBeLessThanOrEqual(2600)
    expect(tall.width * tall.height).toBeLessThanOrEqual(4_000_000)
  })

  it('handles degenerate zero dimensions safely', () => {
    expect(computeOcrDimensions(0, 0)).toEqual({ width: 1, height: 1 })
  })
})
