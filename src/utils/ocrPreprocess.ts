/**
 * Preprocess a receipt image using Canvas 2D before passing it to Tesseract.js.
 * Upscales small crops, converts to grayscale, and applies adaptive mean thresholding
 * (via an integral image) so shadows, glare, and faint thermal ink read cleanly.
 */
export async function preprocessForOcr(imageSrc: string): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return imageSrc

  try {
    const img = await loadImage(imageSrc)
    const maxWidth = 2200
    const minWidth = 1400
    let scale = 1
    if (img.naturalWidth > maxWidth) scale = maxWidth / img.naturalWidth
    else if (img.naturalWidth > 0 && img.naturalWidth < minWidth) scale = Math.min(2, minWidth / img.naturalWidth)

    const width = Math.max(1, Math.round(img.naturalWidth * scale))
    const height = Math.max(1, Math.round(img.naturalHeight * scale))

    const canvas = document.createElement('canvas')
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
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to load image for OCR preprocessing'))
    img.src = src
  })
}
