declare module 'libheif-js/libheif-wasm/libheif.js' {
  export interface HeifImage {
    get_width(): number
    get_height(): number
    display(imageData: ImageData, callback: (result: ImageData | null) => void): void
  }

  export interface LibHeif {
    HeifDecoder: new () => {
      decode(data: Uint8Array): HeifImage[]
    }
  }

  function factory(options?: {
    instantiateWasm?: (
      imports: WebAssembly.Imports,
      done: (instance: WebAssembly.Instance) => WebAssembly.Exports
    ) => WebAssembly.Exports
  }): LibHeif
  export default factory
}
