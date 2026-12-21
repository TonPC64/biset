import libheifFactory, { type LibHeif } from 'libheif-js/libheif-wasm/libheif.js'
import wasmUrl from 'libheif-js/libheif-wasm/libheif.wasm?url'

let loading: Promise<LibHeif> | null = null

// Load libheif with its .wasm as a separate file: ~0.5 MB smaller than the base64 bundle,
// and compileStreaming compiles off the main thread while downloading.
// libheif.js is a sync-instantiation build, so the instance must be created inside the hook.
export function loadLibheif(): Promise<LibHeif> {
  loading ??= fetch(wasmUrl)
    .then((res) => {
      if (!res.ok) throw new Error(`Failed to load libheif.wasm: HTTP ${res.status}`)
      return WebAssembly.compileStreaming(res)
    })
    .then((compiled) =>
      libheifFactory({
        instantiateWasm: (imports, done) => done(new WebAssembly.Instance(compiled, imports))
      })
    )
    .catch((err) => {
      loading = null // allow retry after a failed download
      throw err
    })
  return loading
}
