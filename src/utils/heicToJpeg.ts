let worker: Worker | null = null

// One conversion at a time: the upload UI only handles a single file per pick
export function heicToJpegBlob(file: File): Promise<Blob> {
  worker ??= new Worker(new URL('./heic.worker.ts', import.meta.url), { type: 'module' })
  const w = worker
  return file.arrayBuffer().then(
    (buf) =>
      new Promise<Blob>((resolve, reject) => {
        w.onmessage = (e: MessageEvent<{ blob?: Blob; error?: string }>) =>
          e.data.blob
            ? resolve(e.data.blob)
            : reject(new Error(e.data.error ?? 'HEIC conversion failed'))
        w.onerror = (e) => {
          worker = null // start fresh next time
          w.terminate()
          reject(new Error(e.message || 'HEIC worker failed'))
        }
        w.postMessage(buf, [buf])
      })
  )
}
