import { readFileSync, existsSync } from 'node:fs'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const root = `${process.cwd()}/`
const wasmPath = `${root}node_modules/libheif-js/libheif-wasm/libheif.wasm`
// example/ is gitignored (private receipt photos) — decode test runs only where they exist
const samplePath = `${root}example/IMG_0905.HEIC`

describe('loadLibheif', () => {
  let fetchSpy: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.resetModules()
    fetchSpy = vi.fn(async (url: string) => {
      expect(url).toMatch(/libheif\.wasm/)
      return new Response(readFileSync(wasmPath), {
        headers: { 'Content-Type': 'application/wasm' }
      })
    })
    vi.stubGlobal('fetch', fetchSpy)
  })

  afterEach(() => vi.unstubAllGlobals())

  it('loads the separate libheif.wasm file instead of the base64 bundle', async () => {
    const { loadLibheif } = await import('../heic')
    const libheif = await loadLibheif()

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(typeof libheif.HeifDecoder).toBe('function')
  })

  it('downloads the wasm only once across calls', async () => {
    const { loadLibheif } = await import('../heic')
    const [a, b] = await Promise.all([loadLibheif(), loadLibheif()])

    expect(a).toBe(b)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('rejects when the wasm download fails, and retries on the next call', async () => {
    fetchSpy.mockResolvedValueOnce(new Response('not found', { status: 404 }))
    const { loadLibheif } = await import('../heic')

    await expect(loadLibheif()).rejects.toThrow()
    await expect(loadLibheif()).resolves.toBeDefined()
  })

  it.skipIf(!existsSync(samplePath))('decodes a real iPhone HEIC photo', async () => {
    const { loadLibheif } = await import('../heic')
    const libheif = await loadLibheif()
    const images = new libheif.HeifDecoder().decode(new Uint8Array(readFileSync(samplePath)))

    expect(images.length).toBeGreaterThan(0)
    expect(images[0].get_width()).toBeGreaterThan(0)
    expect(images[0].get_height()).toBeGreaterThan(0)
  })
})
