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
 * Preprocess a receipt image using Canvas 2D before passing it to Tesseract.js.
 * Safe across desktop and mobile browsers (iOS Safari, Android Chrome, Firefox, Edge):
 * caps canvas area at ~4 MP, avoids crossOrigin on blob/data URLs, and releases memory after export.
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

    // Luminance grayscale + integral image for fast O(W*H) adaptive threshold
    const gray = new Uint8Array(count)
    const integral = new Uint32Array((width + 1) * (height + 1))

    for (let y = 0; y < height; y++) {
      let rowSum = 0
      const rowOffset = y * width
      const intRow = (y + 1) * (width + 1)
      const prevIntRow = y * (width + 1)
      for (let x = 0; x < width; x++) {
        const idx = (rowOffset + x) * 4
        const lum = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2])
        gray[rowOffset + x] = lum
        rowSum += lum
        integral[intRow + x + 1] = integral[prevIntRow + x + 1] + rowSum
      }
    }

    // Bradley–Roth adaptive thresholding: good balance for Thai dot-matrix thermal receipts
    const radius = Math.max(12, Math.round(Math.min(width, height) / 40))
    const bias = 0.12 // pixel must be at least 12% darker than local average to become ink

    for (let y = 0; y < height; y++) {
      const y1 = Math.max(0, y - radius)
      const y2 = Math.min(height - 1, y + radius)
      const rowOffset = y * width
      const intTop = y1 * (width + 1)
      const intBot = (y2 + 1) * (width + 1)
      for (let x = 0; x < width; x++) {
        const x1 = Math.max(0, x - radius)
        const x2 = Math.min(width - 1, x + radius)
        const area = (x2 - x1 + 1) * (y2 - y1 + 1)
        const sum =
          integral[intBot + x2 + 1] -
          integral[intTop + x2 + 1] -
          integral[intBot + x1] +
          integral[intTop + x1]
        const mean = sum / area
        const val = gray[rowOffset + x] < mean * (1 - bias) ? 0 : 255
        const idx = (rowOffset + x) * 4
        data[idx] = val
        data[idx + 1] = val
        data[idx + 2] = val
        data[idx + 3] = 255
      }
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
