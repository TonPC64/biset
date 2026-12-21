/**
 * Compute target OCR dimensions that stay crisp for Tesseract while respecting
 * mobile Safari / Android WebView canvas memory limits (~4 MP max).
 */
export function computeOcrDimensions(
  naturalWidth: number,
  naturalHeight: number,
  opts = { minWidth: 1200, maxWidth: 1800, maxHeight: 2600, maxPixels: 4_000_000 }
): { width: number; height: number } {
  if (naturalWidth <= 0 || naturalHeight <= 0) return { width: 1, height: 1 }

  let scale = 1
  if (naturalWidth < opts.minWidth) {
    scale = Math.min(2, opts.minWidth / naturalWidth)
  }
  if (naturalWidth * scale > opts.maxWidth) {
    scale = opts.maxWidth / naturalWidth
  }
  if (naturalHeight * scale > opts.maxHeight) {
    scale = opts.maxHeight / naturalHeight
  }
  if (naturalWidth * naturalHeight * scale * scale > opts.maxPixels) {
    scale = Math.sqrt(opts.maxPixels / (naturalWidth * naturalHeight))
  }

  return {
    width: Math.max(1, Math.round(naturalWidth * scale)),
    height: Math.max(1, Math.round(naturalHeight * scale))
  }
}

/**
 * Gentle Canvas 2D preprocessing for Tesseract.js (cross-browser safe, mobile Safari <= 4 MP).
 * Converts to grayscale and applies a soft 2%–98% contrast stretch WITHOUT hard binarization —
 * hard thresholding destroys thin Thai vowel/tone marks and drops Tesseract accuracy dramatically.
 */
export async function preprocessForOcr(imageSrc: string): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return imageSrc

  let canvas: HTMLCanvasElement | null = null
  try {
    const img = await loadImage(imageSrc)
    const { width, height } = computeOcrDimensions(img.naturalWidth, img.naturalHeight)

    canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return imageSrc

    ctx.drawImage(img, 0, 0, width, height)
    const imageData = ctx.getImageData(0, 0, width, height)
    const data = imageData.data
    const count = width * height

    // Luminance grayscale + histogram for soft percentile contrast stretch
    const gray = new Uint8Array(count)
    const hist = new Uint32Array(256)
    for (let i = 0; i < count; i++) {
      const idx = i * 4
      const lum = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2])
      gray[i] = lum
      hist[lum]++
    }

    const lowTarget = Math.floor(count * 0.02)
    const highTarget = Math.floor(count * 0.98)
    let acc = 0
    let low = 0
    let high = 255
    for (let v = 0; v < 256; v++) {
      acc += hist[v]
      if (acc >= lowTarget) {
        low = v
        break
      }
    }
    acc = 0
    for (let v = 255; v >= 0; v--) {
      acc += hist[v]
      if (acc >= count - highTarget) {
        high = v
        break
      }
    }

    // Only stretch if there is meaningful dynamic range to avoid blowing out low-contrast crops
    const range = high - low
    const shouldStretch = range >= 40 && range < 230
    const scale = shouldStretch ? 255 / range : 1

    for (let i = 0; i < count; i++) {
      const lum = shouldStretch
        ? Math.max(0, Math.min(255, Math.round((gray[i] - low) * scale)))
        : gray[i]
      const idx = i * 4
      data[idx] = lum
      data[idx + 1] = lum
      data[idx + 2] = lum
      data[idx + 3] = 255
    }

    ctx.putImageData(imageData, 0, 0)
    return canvas.toDataURL('image/png')
  } catch {
    return imageSrc
  } finally {
    // Release backing store immediately for low-memory mobile browsers (iOS Safari)
    if (canvas) {
      canvas.width = 0
      canvas.height = 0
    }
  }
}

/**
 * Color-preserving preprocessing tuned for neural OCR (PaddleOCR PP-OCRv5):
 * caps resolution at ~4 MP, applies gentle luminance-based contrast stretch (2%–98%),
 * and applies a light unsharp mask so faint thermal ink pops without erasing Thai diacritics.
 */
export async function preprocessCanvasForNeuralOcr(imageSrc: string): Promise<HTMLCanvasElement> {
  const img = await loadImage(imageSrc)
  const { width, height } = computeOcrDimensions(img.naturalWidth, img.naturalHeight)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D unavailable')

  ctx.drawImage(img, 0, 0, width, height)

  try {
    const imageData = ctx.getImageData(0, 0, width, height)
    const data = imageData.data
    const count = width * height

    // 1. Histogram of luminance for gentle color-preserving contrast stretch
    const hist = new Uint32Array(256)
    for (let i = 0; i < count; i++) {
      const idx = i * 4
      const lum = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2])
      hist[lum]++
    }
    const lowTarget = Math.floor(count * 0.02)
    const highTarget = Math.floor(count * 0.98)
    let acc = 0
    let low = 0
    let high = 255
    for (let v = 0; v < 256; v++) {
      acc += hist[v]
      if (acc >= lowTarget) {
        low = v
        break
      }
    }
    acc = 0
    for (let v = 255; v >= 0; v--) {
      acc += hist[v]
      if (acc >= count - highTarget) {
        high = v
        break
      }
    }

    const range = high - low
    if (range >= 40 && range < 230) {
      const gain = 255 / range
      for (let i = 0; i < count; i++) {
        const idx = i * 4
        data[idx] = Math.max(0, Math.min(255, Math.round((data[idx] - low) * gain)))
        data[idx + 1] = Math.max(0, Math.min(255, Math.round((data[idx + 1] - low) * gain)))
        data[idx + 2] = Math.max(0, Math.min(255, Math.round((data[idx + 2] - low) * gain)))
      }
    }

    // 2. Mild 3×3 unsharp mask (amount 0.35) to sharpen faint thermal strokes without halos
    const src = new Uint8ClampedArray(data)
    const amount = 0.35
    const rowStride = width * 4
    for (let y = 1; y < height - 1; y++) {
      const row = y * rowStride
      for (let x = 1; x < width - 1; x++) {
        const idx = row + x * 4
        for (let c = 0; c < 3; c++) {
          const center = src[idx + c]
          const blur =
            (src[idx - rowStride + c] +
              src[idx + rowStride + c] +
              src[idx - 4 + c] +
              src[idx + 4 + c] +
              center * 4) /
            8
          data[idx + c] = Math.max(0, Math.min(255, Math.round(center + amount * (center - blur))))
        }
      }
    }

    ctx.putImageData(imageData, 0, 0)
  } catch {
    // Privacy-hardened canvas (getImageData blocked) — keep the resized raw image
  }

  return canvas
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    // Only request CORS for remote URLs; blob:/data: URLs can fail on some mobile WebViews when set
    if (/^https?:/i.test(src)) {
      img.crossOrigin = 'anonymous'
    }
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to load image for OCR preprocessing'))
    img.src = src
  })
}
