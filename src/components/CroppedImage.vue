<template>
  <div class="flex flex-col gap-4 mb-4">
    <cropper :src="currentSrc" @change="change" ref="cropperRef"></cropper>

    <!-- Styled file upload area -->
    <label
      class="glass flex flex-col items-center justify-center w-full h-32 rounded-[20px] cursor-pointer transition-colors"
    >
      <div class="flex flex-col items-center gap-2">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-8 w-8"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.5"
            d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
          />
        </svg>
        <span class="text-sm font-medium">Tap to upload receipt</span>
        <span class="text-xs">JPG, PNG, HEIC supported</span>
      </div>
      <input type="file" class="hidden" accept="image/*,.heic,.heif" @change="handleFileChange" />
    </label>

    <div class="flex gap-2" v-if="currentSrc">
      <button class="gbtn dim flex-1" :disabled="!currentSrc" @click="rotateImage">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-4 w-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
          />
        </svg>
        Rotate
      </button>
      <button class="gbtn accent flex-1" @click="cropImage">
        <ScissorsIcon class="h-4 w-4 shrink-0" />
        Crop
      </button>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref, onUnmounted } from 'vue'
import { ScissorsIcon } from '@heroicons/vue/24/outline'
import { Cropper, type CropperResult } from 'vue-advanced-cropper'
import 'vue-advanced-cropper/dist/style.css'

async function heicToJpegObjectUrl(file: File): Promise<string> {
  const { heicToJpegBlob } = await import('@/utils/heicToJpeg')
  return URL.createObjectURL(await heicToJpegBlob(file))
}

async function rotateDataUrl(src: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = img.height
      canvas.height = img.width
      const ctx = canvas.getContext('2d')!
      ctx.translate(canvas.width / 2, canvas.height / 2)
      ctx.rotate(Math.PI / 2)
      ctx.drawImage(img, -img.width / 2, -img.height / 2)
      resolve(canvas.toDataURL('image/jpeg', 0.9))
    }
    img.onerror = () => reject(new Error('Failed to load image for rotation'))
    img.src = src
  })
}

export default defineComponent({
  name: 'CroppedImage',
  components: { Cropper, ScissorsIcon },
  props: {
    imageSrc: String
  },
  setup(props, { emit }) {
    const cropperRef = ref<typeof Cropper | null>(null)
    const currentSrc = ref<string>('')
    let heicObjectUrl: string | null = null

    onUnmounted(() => {
      if (heicObjectUrl) URL.revokeObjectURL(heicObjectUrl)
    })

    const handleFileChange = async (event: Event) => {
      const input = event.target as HTMLInputElement
      const files = input.files
      if (!files || files.length === 0) return

      const file = files[0]
      const isHeic =
        file.type === 'image/heic' ||
        file.type === 'image/heif' ||
        /\.heic$/i.test(file.name) ||
        /\.heif$/i.test(file.name)

      try {
        let src: string
        if (isHeic) {
          if (heicObjectUrl) URL.revokeObjectURL(heicObjectUrl)
          heicObjectUrl = await heicToJpegObjectUrl(file)
          src = heicObjectUrl
        } else {
          src = await new Promise<string>((resolve) => {
            const reader = new FileReader()
            reader.onload = (e) => resolve(e.target!.result as string)
            reader.readAsDataURL(file)
          })
        }
        currentSrc.value = src
        emit('imageChange', src)
      } catch (err) {
        emit(
          'heicError',
          err instanceof Error
            ? err.message
            : 'Could not read HEIC file. Try exporting as JPEG from Photos.'
        )
      }
    }

    const rotateImage = async () => {
      if (!currentSrc.value) return
      const rotated = await rotateDataUrl(currentSrc.value)
      if (heicObjectUrl && currentSrc.value === heicObjectUrl) {
        URL.revokeObjectURL(heicObjectUrl)
        heicObjectUrl = null
      }
      currentSrc.value = rotated
      emit('imageChange', rotated)
    }

    const change = () => {}

    const cropImage = () => {
      const cropper = cropperRef.value as typeof Cropper
      const data = cropper.getResult() as CropperResult
      const canvas = data.canvas
      if (!canvas) return
      const result = canvas.toDataURL('image/jpeg')
      currentSrc.value = result
      emit('imageChange', result)
    }

    return { cropperRef, currentSrc, handleFileChange, rotateImage, change, cropImage }
  }
})
</script>
