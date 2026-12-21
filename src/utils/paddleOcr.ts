import type { PaddleOcrResult, PaddleOcrService } from 'ppu-paddle-ocr/web'
import { computeOcrDimensions } from './ocrPreprocess'

const CACHE_NAME = 'biset-paddle-ocr-v5-th'

let servicePromise: Promise<PaddleOcrService> | null = null

async function fetchCachedArrayBuffer(
  url: string,
  onChunk?: (loaded: number, total: number) => void
): Promise<ArrayBuffer> {
  const canCache = typeof caches !== 'undefined'
  if (canCache) {
    try {
      const cache = await caches.open(CACHE_NAME)
      const hit = await cache.match(url)
      if (hit) {
        const buf = await hit.arrayBuffer()
        onChunk?.(buf.byteLength, buf.byteLength)
        return buf
      }
    } catch {
      // Cache API unavailable (e.g. private mode / sandboxed iframe) — fall through to network
    }
  }

  const res = await fetch(url, { referrerPolicy: 'no-referrer' })
  if (!res.ok) throw new Error(`Failed to download OCR model (${res.status})`)

  const total = Number(res.headers.get('content-length') ?? 0)
  let buf: ArrayBuffer
  if (res.body && onChunk) {
    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    let loaded = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      loaded += value.byteLength
      onChunk(loaded, total)
    }
    const merged = new Uint8Array(loaded)
    let offset = 0
    for (const chunk of chunks) {
      merged.set(chunk, offset)
      offset += chunk.byteLength
    }
    buf = merged.buffer
  } else {
    buf = await res.arrayBuffer()
    onChunk?.(buf.byteLength, buf.byteLength)
  }

  if (canCache) {
    try {
      const cache = await caches.open(CACHE_NAME)
      await cache.put(
        url,
        new Response(buf.slice(0), {
          headers: { 'Content-Type': 'application/octet-stream' }
        })
      )
    } catch {
      // Ignore quota / private-mode cache write errors
    }
  }

  return buf
}

async function getPaddleService(
  onProgress?: (progress: number, status: string) => void
): Promise<PaddleOcrService> {
  if (servicePromise) return servicePromise

  servicePromise = (async () => {
    const { PaddleOcrService: Service, V5_THAI_MOBILE_MODEL } = await import('ppu-paddle-ocr/web')
    onProgress?.(0.05, 'Downloading Thai OCR model (PP-OCRv5)…')

    // Track combined download progress across detection (~4.5 MB) + recognition (~7.5 MB) + dict (~2 KB)
    const totals = [4_748_769, 7_915_510, 1_768]
    const loaded = [0, 0, 0]
    const report = () => {
      const sumTotal = totals.reduce((a, b) => a + b, 0)
      const sumLoaded = loaded.reduce((a, b) => a + b, 0)
      onProgress?.(0.05 + 0.65 * Math.min(1, sumLoaded / sumTotal), 'Downloading Thai OCR model (PP-OCRv5)…')
    }

    const [detBuf, recBuf, dictBuf] = await Promise.all([
      fetchCachedArrayBuffer(V5_THAI_MOBILE_MODEL.detection, (l, t) => {
        loaded[0] = l
        if (t > 0) totals[0] = t
        report()
      }),
      fetchCachedArrayBuffer(V5_THAI_MOBILE_MODEL.recognition, (l, t) => {
        loaded[1] = l
        if (t > 0) totals[1] = t
        report()
      }),
      fetchCachedArrayBuffer(V5_THAI_MOBILE_MODEL.charactersDictionary, (l, t) => {
        loaded[2] = l
        if (t > 0) totals[2] = t
        report()
      })
    ])

    onProgress?.(0.75, 'Starting PP-OCRv5 engine…')

    const service = new Service({
      model: {
        detection: detBuf,
        recognition: recBuf,
        charactersDictionary: dictBuf
      }
    })
    await service.initialize()
    return service
  })().catch((err) => {
    // Allow retry if download or initialization failed
    servicePromise = null
    throw err
  })

  return servicePromise
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    if (/^https?:/i.test(src)) {
      img.crossOrigin = 'anonymous'
    }
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to load receipt image'))
    img.src = src
  })
}

async function imageToCanvas(imageSrc: string): Promise<HTMLCanvasElement> {
  const img = await loadImage(imageSrc)
  // Keep color RGB (PP-OCRv5 expects natural images) and cap at 4 MP for mobile Safari safety
  const { width, height } = computeOcrDimensions(img.naturalWidth, img.naturalHeight)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D unavailable')
  ctx.drawImage(img, 0, 0, width, height)
  return canvas
}

/** Format PaddleOCR line-grouped boxes cleanly into newline-separated text lines. */
export function formatPaddleLines(result: Pick<PaddleOcrResult, 'lines' | 'text'>): string {
  if (!result.lines?.length) return result.text ?? ''
  return result.lines
    .map((line) =>
      line
        .map((token) => token.text.trim())
        .filter(Boolean)
        .join(' ')
    )
    .filter(Boolean)
    .join('\n')
}

export interface PaddleScanOutput {
  text: string
  confidence: number
}

/**
 * Run PP-OCRv5 Thai locally in the browser via ONNX Runtime Web (WebGPU with WASM fallback).
 * Models (~12 MB) are cached in the Cache API after first download for offline use.
 */
export async function paddleOcrReceipt(
  imageSrc: string,
  onProgress?: (progress: number, status: string) => void
): Promise<PaddleScanOutput> {
  const service = await getPaddleService(onProgress)
  onProgress?.(0.85, 'Reading receipt with PP-OCRv5…')

  const canvas = await imageToCanvas(imageSrc)
  try {
    const result = await service.recognize(canvas, { noCache: true })
    onProgress?.(1, 'Done')
    return {
      text: formatPaddleLines(result),
      confidence: result.confidence
    }
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}
