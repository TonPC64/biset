<template>
  <div>
    <div class="glass flex items-center gap-3 mb-4 px-4 py-3 rounded-[24px] max-w-[720px] mx-auto">
      <router-link to="/" class="gbtn dim gap-1">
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
            d="M10 19l-7-7m0 0l7-7m-7 7h18"
          />
        </svg>
        Back
      </router-link>
      <h1 class="text-xl font-bold flex-1" style="color: var(--ink)">Scan Receipt</h1>
      <!-- Gemini key settings toggle -->
      <button
        class="gbtn dim"
        style="padding: 7px 14px; font-size: 12px"
        @click="showKeyInput = !showKeyInput"
      >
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
            d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
          />
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
          />
        </svg>
        AI Key
      </button>
    </div>

    <div class="max-w-[720px] mx-auto">
      <!-- Gemini API key input -->
      <div v-if="showKeyInput" class="mb-4 flex gap-2 items-center">
        <input
          v-model="geminiKeyDraft"
          type="password"
          placeholder="Gemini API key (stored locally)"
          class="gfield flex-1"
        />
        <button class="gbtn accent" @click="saveKey">Save</button>
        <button v-if="geminiKey" class="gbtn danger" @click="clearKey">Clear</button>
      </div>
      <div v-if="geminiKey && !showKeyInput" class="mb-3 text-xs" style="color: var(--success)">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-4 w-4 inline mr-1"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M5 13l4 4L19 7"
          /></svg
        >Gemini AI key set — using {{ geminiModel }}
      </div>
      <div v-if="!geminiKey && !showKeyInput" class="mb-3 text-xs" style="color: var(--ink-faint)">
        No AI key — using local <strong>PaddleOCR (PP-OCRv5 Thai)</strong>. Tap AI Key to add a
        Gemini key for even better accuracy ({{ geminiModel }}).
      </div>

      <!-- Error alert -->
      <div
        v-if="errorMsg"
        class="glass mb-4"
        style="border-radius: 18px; padding: 12px 18px; color: var(--danger); font-weight: 600"
      >
        <span>{{ errorMsg }}</span>
      </div>

      <!-- Step 1 + 2: Upload & Crop -->
      <div v-if="!ocrDone" class="mb-4">
        <CroppedImage
          :imageSrc="imageSrc"
          @imageChange="onImageChange"
          @heicError="errorMsg = $event"
        />

        <!-- OCR / Gemini button + progress -->
        <div v-if="imageSrc" class="mt-4">
          <div v-if="ocrProgress > 0 && ocrProgress < 1" class="mb-2">
            <p class="text-sm mb-1" style="color: var(--ink-dim)">
              {{ ocrStatusLabel || `Recognising text ${Math.round(ocrProgress * 100)}%` }}
              <span v-if="ocrProgress < 0.7" class="text-xs"
                >(First run downloads ~12 MB, cached offline)</span
              >
            </p>
            <progress class="progress progress-info w-full" :value="ocrProgress" max="1"></progress>
          </div>
          <button class="gbtn accent w-full" :disabled="ocrRunning" @click="runOCR">
            {{
              ocrRunning
                ? geminiKey
                  ? `Reading with ${geminiModel}…`
                  : ocrStatusLabel || 'Reading receipt…'
                : geminiKey
                  ? `Read Receipt (${geminiModel})`
                  : 'Run Local OCR (PP-OCRv5 Thai)'
            }}
          </button>
        </div>
      </div>

      <!-- Step 3: Review table -->
      <div v-if="ocrDone">
        <div
          v-if="reviewRows.length === 0"
          class="glass mb-4"
          style="border-radius: 18px; padding: 12px 18px; color: var(--ink-dim); font-weight: 600"
        >
          <span>No items parsed. Add rows manually below.</span>
        </div>

        <div class="glass rounded-[28px] overflow-hidden mb-4">
          <table class="table w-full">
            <thead>
              <tr
                style="
                  background: rgba(255, 255, 255, 0.4);
                  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
                "
              >
                <th>Name</th>
                <th class="hidden md:table-cell text-right w-28">Price (฿)</th>
                <th class="hidden md:table-cell w-40">Type</th>
                <th class="text-center w-10">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    class="h-4 w-4 mx-auto"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6l-1 14H6L5 6" />
                    <path d="M10 11v6" />
                    <path d="M14 11v6" />
                    <path d="M9 6V4h6v2" />
                  </svg>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in reviewRows"
                :key="row.id"
                class="hover:bg-white/30 transition-colors"
                style="border-bottom: 1px solid rgba(0, 0, 0, 0.04)"
              >
                <td>
                  <div class="relative mb-1">
                    <input
                      :ref="`name_${row.id}`"
                      v-model="row.name"
                      :name="`item_name_${row.id}`"
                      type="text"
                      placeholder="Item name"
                      aria-label="Item name"
                      class="gfield w-full"
                      style="padding: 7px 32px 7px 12px; font-size: 13px"
                    />
                    <button
                      v-if="row.name"
                      type="button"
                      aria-label="Clear item name"
                      class="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-full opacity-50 hover:opacity-100 transition-opacity"
                      @click="clearName(row)"
                    >
                      <XMarkIcon class="w-4 h-4" />
                    </button>
                  </div>
                  <!-- mobile: price + type full width, 50/50 -->
                  <div class="flex gap-2 md:hidden">
                    <input
                      v-model.number="row.price"
                      :name="`item_price_${row.id}`"
                      aria-label="Price"
                      type="text"
                      inputmode="decimal"
                      class="gfield flex-1 text-right"
                      style="padding: 6px 10px; font-size: 12px"
                      placeholder="฿"
                    />
                    <div class="sel-wrap flex-1">
                      <select
                        v-model="row.type"
                        :name="`item_type_${row.id}`"
                        aria-label="Type"
                        class="gfield"
                        style="padding: 6px 10px; font-size: 12px"
                      >
                        <option :value="null" disabled>Type</option>
                        <option v-for="t in types" :key="t.value" :value="t.value">
                          {{ t.text }}
                        </option>
                      </select>
                    </div>
                  </div>
                </td>
                <td class="hidden md:table-cell">
                  <input
                    v-model.number="row.price"
                    :name="`item_price_${row.id}_md`"
                    aria-label="Price"
                    type="text"
                    inputmode="decimal"
                    class="gfield w-full text-right"
                    style="padding: 7px 12px; font-size: 13px"
                  />
                </td>
                <td class="hidden md:table-cell">
                  <div class="sel-wrap w-40">
                    <select
                      v-model="row.type"
                      :name="`item_type_${row.id}_md`"
                      aria-label="Type"
                      class="gfield"
                      style="padding: 7px 12px; font-size: 13px"
                    >
                      <option :value="null" disabled>Select type</option>
                      <option v-for="t in types" :key="t.value" :value="t.value">
                        {{ t.text }}
                      </option>
                    </select>
                  </div>
                </td>
                <td class="text-center align-middle">
                  <button
                    type="button"
                    class="gbtn icon-only sm danger"
                    aria-label="Remove item"
                    @click="removeRow(row.id)"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      class="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6l-1 14H6L5 6" />
                      <path d="M10 11v6" />
                      <path d="M14 11v6" />
                      <path d="M9 6V4h6v2" />
                    </svg>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="ocrDone && (usedEngine || detectedDate || detectedStore || totalNote)" class="mb-3 px-1">
          <div class="flex flex-wrap items-center gap-2 text-xs" style="color: var(--ink-dim)">
            <span v-if="usedEngine" class="badge badge-sm badge-ghost">
              {{ usedEngine }}
            </span>
            <span v-if="detectedStore" class="badge badge-sm badge-ghost">
              Store: {{ detectedStoreLabel }}
            </span>
            <span v-if="detectedDate" class="badge badge-sm badge-ghost">
              Date: {{ detectedDate }}
            </span>
            <span
              v-if="totalNote"
              class="badge badge-sm"
              :class="totalMatches === false ? 'badge-warning' : 'badge-success'"
            >
              {{ totalNote }}
            </span>
          </div>
        </div>

        <div class="flex justify-between items-center mb-4 px-1">
          <button class="gbtn dim" @click="addRow">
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
                d="M12 4v16m8-8H4"
              />
            </svg>
            Add row
          </button>
          <span class="font-bold" style="color: var(--ink)">Total: {{ formatPrice(total) }}</span>
        </div>

        <div class="flex gap-3">
          <button class="gbtn dim flex-1" @click="resetScan">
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
            Scan again
          </button>
          <button class="gbtn accent flex-1" @click="confirmItems">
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
                d="M5 13l4 4L19 7"
              />
            </svg>
            Add to List
          </button>
        </div>
      </div>
    </div>
    <!-- /max-w content wrapper -->

    <!-- Jump to bottom / top FAB (review step) -->
    <button
      v-if="imageSrc"
      class="gbtn icon-only"
      style="position: fixed; right: 20px; bottom: 24px; z-index: 50; width: 52px; height: 52px"
      @click="jumpBottom"
      aria-label="Jump to bottom"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        class="h-6 w-6"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M19 14l-7 7m0 0l-7-7m7 7V3"
        />
      </svg>
    </button>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import { useRouter } from 'vue-router'
import Tesseract from 'tesseract.js'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import CroppedImage from '@/components/CroppedImage.vue'
import { parseReceipt, type ScannedItem } from '@/utils/receiptParser'
import { preprocessForOcr } from '@/utils/ocrPreprocess'
import { paddleOcrReceipt } from '@/utils/paddleOcr'
import { findOptionText, STORES, TYPES } from '@/utils/options'
import {
  geminiScanReceipt,
  getStoredGeminiKey,
  saveGeminiKey,
  GEMINI_KEY_STORAGE,
  GEMINI_MODEL
} from '@/utils/geminiOcr'

interface ReviewRow {
  id: number
  name: string
  price: number
  type: string | null
}

export default defineComponent({
  name: 'ScanView',
  components: { CroppedImage, XMarkIcon },
  setup() {
    return { router: useRouter() }
  },
  data() {
    return {
      imageSrc: '' as string,
      ocrRunning: false,
      ocrProgress: 0,
      ocrStatusLabel: '',
      ocrDone: false,
      usedEngine: '',
      reviewRows: [] as ReviewRow[],
      detectedDate: null as string | null,
      detectedStore: null as string | null,
      printedTotal: null as number | null,
      totalMatches: null as boolean | null,
      errorMsg: '' as string,
      nextRowId: 0,
      showKeyInput: false,
      geminiKey: getStoredGeminiKey(),
      geminiKeyDraft: getStoredGeminiKey(),
      geminiModel: GEMINI_MODEL,
      types: TYPES
    }
  },
  computed: {
    total(): number {
      return this.reviewRows.reduce((sum, r) => sum + (r.price || 0), 0)
    },
    detectedStoreLabel(): string {
      return this.detectedStore ? findOptionText(this.detectedStore, STORES) || this.detectedStore : ''
    },
    totalNote(): string {
      if (this.printedTotal === null) return ''
      return this.totalMatches
        ? `Total matches receipt (฿${this.formatPrice(this.printedTotal)})`
        : `Receipt total: ฿${this.formatPrice(this.printedTotal)} — check items`
    }
  },
  methods: {
    saveKey() {
      saveGeminiKey(this.geminiKeyDraft)
      this.geminiKey = this.geminiKeyDraft.trim()
      this.showKeyInput = false
    },
    clearKey() {
      localStorage.removeItem(GEMINI_KEY_STORAGE)
      this.geminiKey = ''
      this.geminiKeyDraft = ''
      this.showKeyInput = false
    },
    onImageChange(src: string) {
      this.imageSrc = src
      this.ocrDone = false
      this.ocrProgress = 0
      this.errorMsg = ''
    },
    async runOCR() {
      if (!this.imageSrc) return
      this.ocrRunning = true
      this.ocrProgress = 0
      this.errorMsg = ''
      try {
        let parsed: ScannedItem[]
        this.detectedDate = null
        this.detectedStore = null
        this.printedTotal = null
        this.totalMatches = null
        this.usedEngine = ''
        this.ocrStatusLabel = ''

        if (this.geminiKey) {
          // Gemini path — fast, accurate, extracts date, store, and item categories (including week1–week5)
          const scanned = await geminiScanReceipt(this.imageSrc)
          parsed = scanned.items
          this.detectedDate = scanned.date
          this.detectedStore = scanned.store
          this.usedEngine = this.geminiModel
        } else {
          // Yield a frame so mobile browsers paint the loading state before heavy OCR work
          await new Promise<void>((resolve) => {
            if (typeof requestAnimationFrame === 'function') {
              requestAnimationFrame(() => resolve())
            } else {
              setTimeout(resolve, 0)
            }
          })

          // Primary local engine: PaddleOCR PP-OCRv5 Thai (WebGPU/WASM, cached offline)
          // Fallback: Tesseract.js with gentle contrast preprocessing
          let text = ''
          try {
            const res = await paddleOcrReceipt(this.imageSrc, (progress, status) => {
              this.ocrProgress = progress
              this.ocrStatusLabel = status
            })
            text = res.text
            this.usedEngine = 'PP-OCRv5 Thai'
          } catch (paddleErr) {
            console.warn('PaddleOCR unavailable, falling back to Tesseract:', paddleErr)
            this.ocrStatusLabel = 'Falling back to Tesseract OCR…'
            const processedSrc = await preprocessForOcr(this.imageSrc)
            const { data } = await Tesseract.recognize(processedSrc, 'tha+eng', {
              logger: (m) => {
                if (m.status === 'recognizing text') {
                  this.ocrProgress = m.progress
                  this.ocrStatusLabel = `Tesseract ${Math.round(m.progress * 100)}%`
                }
              }
            })
            text = data.text
            this.usedEngine = 'Tesseract (fallback)'
          }

          if (!text.trim()) {
            this.errorMsg = 'No text detected. Try cropping closer to the receipt.'
            this.ocrDone = true
            this.reviewRows = []
            return
          }
          const scanned = parseReceipt(text)
          parsed = scanned.items
          this.detectedDate = scanned.date
          this.detectedStore = scanned.store
          this.printedTotal = scanned.printedTotal
          this.totalMatches = scanned.totalMatches
        }

        this.reviewRows = parsed.map((item) => ({
          id: this.nextRowId++,
          name: item.name,
          price: item.price,
          type: item.type ?? null
        }))
        this.ocrDone = true
      } catch (err: unknown) {
        if (err instanceof Error && err.message === 'NO_KEY') {
          this.errorMsg = 'No Gemini API key. Tap AI Key to add one, or use Tesseract OCR.'
        } else {
          this.errorMsg = err instanceof Error ? err.message : 'OCR failed'
        }
      } finally {
        this.ocrRunning = false
      }
    },
    clearName(row: ReviewRow) {
      row.name = ''
      // refs inside v-for are arrays in Vue 3
      const el = this.$refs[`name_${row.id}`] as HTMLInputElement | HTMLInputElement[] | undefined
      ;(Array.isArray(el) ? el[0] : el)?.focus()
    },
    removeRow(id: number) {
      this.reviewRows = this.reviewRows.filter((r) => r.id !== id)
    },
    addRow() {
      this.reviewRows.push({ id: this.nextRowId++, name: '', price: 0, type: null })
    },
    resetScan() {
      this.imageSrc = ''
      this.ocrDone = false
      this.ocrProgress = 0
      this.ocrStatusLabel = ''
      this.usedEngine = ''
      this.reviewRows = []
      this.detectedDate = null
      this.detectedStore = null
      this.printedTotal = null
      this.totalMatches = null
      this.errorMsg = ''
    },
    jumpBottom() {
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })
    },
    formatPrice(p: number): string {
      return p.toLocaleString('th-TH', { minimumFractionDigits: 2 })
    },
    confirmItems() {
      const scannedItems = this.reviewRows
        .filter((r) => r.name.trim() && r.price !== null && r.price !== undefined)
        .map((r) => ({ name: r.name.trim(), type: r.type, price: r.price }))
      if (scannedItems.length === 0) {
        this.errorMsg = 'No valid items to add. Fill in at least one name and price.'
        return
      }
      this.router.push({
        path: '/',
        state: {
          scannedItems,
          scannedDate: this.detectedDate,
          scannedStore: this.detectedStore
        }
      })
    }
  }
})
</script>
