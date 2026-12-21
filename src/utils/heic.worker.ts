// Decodes HEIC → JPEG off the main thread (decode + encode took ~550 ms of main-thread time per photo)
import { loadLibheif } from './heic'

self.onmessage = async (e: MessageEvent<ArrayBuffer>) => {
  try {
    const libheif = await loadLibheif()
    const images = new libheif.HeifDecoder().decode(new Uint8Array(e.data))
    if (!images || images.length === 0) throw new Error('No images found in HEIC file')

    const image = images[0]
    const width = image.get_width()
    const height = image.get_height()
    const imageData = new ImageData(width, height)
    await new Promise<void>((resolve, reject) =>
      image.display(imageData, (d) => (d ? resolve() : reject(new Error('HEIF processing error'))))
    )

    const canvas = new OffscreenCanvas(width, height)
    canvas.getContext('2d')!.putImageData(imageData, 0, 0)
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
    self.postMessage({ blob })
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : String(err) })
  }
}
