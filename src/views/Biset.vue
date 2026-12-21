<script setup lang="ts">
import { TrashIcon, UserGroupIcon } from '@heroicons/vue/24/outline'
import { PlusIcon } from '@heroicons/vue/24/solid'
import { useClipboard } from '@vueuse/core'
import { defineComponent } from 'vue'
import PeopleSetup from '@/components/PeopleSetup.vue'
import SheetConnect from '@/components/SheetConnect.vue'
import { Cog6ToothIcon } from '@heroicons/vue/24/outline'
</script>

<template>
  <div>
    <!-- Header -->
    <div class="glass rounded-[28px] overflow-hidden mb-4 max-w-[720px] mx-auto">
      <!-- Row 1 (mobile) / Single row (tablet+): Scan | Date | Store | [payer md+] | Reset -->
      <div class="flex gap-3 items-center px-4 py-3">
        <router-link to="/scan" class="gbtn icon-only">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
            />
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
            />
          </svg>
        </router-link>

        <div class="sel-wrap min-w-0 flex-1">
          <select
            id="store"
            v-model="store"
            ref="store"
            class="gfield"
            :class="{ 'border-red-400': storeValidate }"
          >
            <option disabled selected value="null">Pick Store</option>
            <option v-for="(t, si) in stores" :key="si" :value="t.value">{{ t.text }}</option>
          </select>
        </div>

        <label class="relative hidden shrink-0 md:block" aria-label="Bill date">
          <span class="sr-only">Bill date</span>
          <input
            id="bill_date"
            v-model="billDate"
            type="date"
            class="gfield w-[110px] md:w-[142px]"
            aria-label="Bill date"
          />
        </label>

        <!-- Payer: visible on tablet+ in row 1, hidden on mobile -->
        <div class="hidden md:flex items-center gap-4">
          <span class="text-sm font-semibold" style="color: var(--ink-faint)">Who pays?</span>
          <label
            v-for="(person, i) in persons"
            :key="'person-' + person.name"
            class="flex items-center gap-2 text-sm"
            style="color: var(--ink)"
          >
            <input type="radio" name="person" class="peer sr-only" :value="i" v-model="payer" />
            <span class="rdot"></span>
            {{ person.name }}
          </label>
          <button
            type="button"
            class="gbtn icon-only sm dim"
            aria-label="People"
            title="Edit people"
            @click="openPeople"
          >
            <UserGroupIcon class="w-4 h-4" />
          </button>
        </div>

        <button class="gbtn dim" onclick="reset_modal.showModal()">Reset</button>
      </div>

      <!-- Row 2 (mobile only): Bill date -->
      <div
        class="flex md:hidden items-center justify-end gap-3 px-4 py-3"
        style="border-top: 1px solid rgba(0, 0, 0, 0.05)"
      >
        <span class="text-sm font-semibold" style="color: var(--ink-faint)">Bill date</span>
        <label aria-label="Bill date">
          <span class="sr-only">Bill date</span>
          <input
            id="bill_date_mobile"
            v-model="billDate"
            type="date"
            class="gfield w-[142px]"
            aria-label="Bill date"
          />
        </label>
      </div>

      <!-- Row 3 (mobile only): Who pays? -->
      <div
        class="flex md:hidden items-center justify-end gap-5 px-4 py-3"
        style="border-top: 1px solid rgba(0, 0, 0, 0.05)"
      >
        <span class="text-sm font-semibold" style="color: var(--ink-faint)">Who pays?</span>
        <label
          v-for="(person, i) in persons"
          :key="'mobile-person-' + person.name"
          class="flex items-center gap-2 text-sm"
          style="color: var(--ink)"
        >
          <input
            type="radio"
            name="person_mobile"
            class="peer sr-only"
            :value="i"
            v-model="payer"
          />
          <span class="rdot"></span>
          {{ person.name }}
        </label>
        <button
          type="button"
          class="gbtn icon-only sm dim"
          aria-label="People"
          title="Edit people"
          @click="openPeople"
        >
          <UserGroupIcon class="w-4 h-4" />
        </button>
      </div>
    </div>
    <!-- end header wrapper -->
    <PeopleSetup ref="peopleSetup" :required="persons.length === 0" @save="onPeopleSaved" />
    <SheetConnect ref="sheetConnect" @save="onSheetSaved" @disconnect="onSheetDisconnected" />

    <!-- Reset modal -->
    <dialog id="reset_modal" class="modal modal-bottom sm:modal-middle">
      <div class="modal-box glass rounded-[28px]">
        <form method="dialog">
          <button class="gbtn icon-only sm absolute right-2 top-2" aria-label="Close">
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
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </form>
        <h3 class="font-bold text-lg" style="color: var(--ink)">Are you sure?</h3>
        <p class="py-4" style="color: var(--ink-dim)">
          Input and report will been reset to start again?
        </p>
        <div class="modal-action">
          <form method="dialog">
            <button class="gbtn danger" @click="reset">Reset</button>
          </form>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop">
        <button>close</button>
      </form>
    </dialog>

    <!-- Shared glass card: list + input -->
    <div class="glass rounded-[28px] overflow-hidden mb-3 max-w-[720px] mx-auto">
      <!-- List: header row -->
      <!-- Mobile: 2-col (Name + Price) -->
      <div
        class="md:hidden grid grid-cols-[1fr_auto] gap-x-3 px-5 py-3 text-xs font-bold uppercase tracking-widest"
        style="color: var(--ink-faint); border-bottom: 1px solid rgba(0, 0, 0, 0.05)"
      >
        <span>Name</span>
        <span class="text-right pr-2">Price</span>
      </div>
      <!-- Tablet+: 4-col -->
      <div
        class="hidden md:grid grid-cols-[1fr_160px_128px_48px] gap-x-3 px-5 py-3 text-xs font-bold uppercase tracking-widest"
        style="color: var(--ink-faint); border-bottom: 1px solid rgba(0, 0, 0, 0.05)"
      >
        <span>Name</span>
        <span>Type</span>
        <span class="text-right">Price</span>
        <span></span>
      </div>

      <!-- List: item rows -->
      <div>
        <div
          :key="i"
          v-for="(item, i) in lists"
          class="px-5 py-2.5 md:grid md:grid-cols-[1fr_160px_128px_48px] md:items-center md:gap-x-3 transition-colors"
          style="border-bottom: 1px solid rgba(0, 0, 0, 0.04)"
        >
          <!-- Tablet+: name only in first col -->
          <div class="hidden md:block font-semibold" style="color: var(--ink)">{{ item.name }}</div>
          <!-- Tablet+ type -->
          <div class="sel-wrap hidden md:block">
            <select
              :id="`item_type_md_${i}`"
              v-model="item.type"
              class="gfield"
              style="padding: 7px 12px; font-size: 13px"
            >
              <option disabled :value="null">Type</option>
              <option v-for="(t, si) in types" :key="si" :value="t.value">{{ t.text }}</option>
            </select>
          </div>
          <!-- Tablet+ price -->
          <div
            class="hidden md:flex text-right font-semibold items-center justify-end"
            :style="
              item.price !== null && item.price < 0 ? 'color: var(--danger)' : 'color: var(--ink)'
            "
          >
            {{ formatPrice(item.price) }}
          </div>
          <!-- Tablet+ delete -->
          <div class="hidden md:flex items-center justify-end">
            <button class="gbtn icon-only sm danger" @click="removeItem(i)">
              <TrashIcon class="w-4 h-4" />
            </button>
          </div>

          <!-- Mobile: row1: name | price, row2: type (half) | spacer | delete (under price) -->
          <div class="md:hidden">
            <div class="flex items-center justify-between mb-1">
              <span class="font-semibold" style="color: var(--ink)">{{ item.name }}</span>
              <span
                class="font-semibold"
                :style="
                  item.price !== null && item.price < 0
                    ? 'color: var(--danger)'
                    : 'color: var(--ink)'
                "
                >{{ formatPrice(item.price) }}</span
              >
            </div>
            <div class="flex items-center gap-2">
              <div class="sel-wrap w-1/2">
                <select
                  :id="`item_type_${i}`"
                  v-model="item.type"
                  class="gfield"
                  style="padding: 7px 12px; font-size: 13px"
                >
                  <option disabled :value="null">Type</option>
                  <option v-for="(t, si) in types" :key="si" :value="t.value">{{ t.text }}</option>
                </select>
              </div>
              <div class="flex-1"></div>
              <button class="gbtn icon-only sm danger" @click="removeItem(i)">
                <TrashIcon class="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Input form: same grid columns, styled as table footer -->
      <form id="input" ref="input" @submit.prevent="addItem">
        <!-- Mobile: Name full row, then Type+Price same row, then + btn. Tablet+: single grid row -->
        <div class="px-5 py-4" style="border-top: 1px solid rgba(0, 0, 0, 0.05)">
          <!-- Tablet+: single grid row -->
          <div class="hidden md:grid md:grid-cols-[1fr_160px_128px_48px] md:gap-x-3">
            <input
              id="input_name"
              autocomplete="off"
              ref="input_name"
              required
              v-model="input.name"
              type="text"
              placeholder="Name"
              class="gfield"
            />
            <div class="sel-wrap">
              <select id="input_type" v-model="input.type" class="gfield">
                <option disabled :value="null">Type</option>
                <option v-for="(t, i) in types" :key="i" :value="t.value">{{ t.text }}</option>
              </select>
            </div>
            <input
              id="input_price"
              autocomplete="off"
              required
              v-model="priceInput"
              type="text"
              placeholder="Price"
              class="gfield"
              @input="calculatePrice"
              @blur="formatPriceInput"
              inputmode="decimal"
              @keypress="allowPrice"
            />
            <button class="gbtn accent w-full" type="submit" aria-label="Add item">
              <PlusIcon class="w-6 h-6 shrink-0" />
            </button>
          </div>
          <!-- Mobile: Name full row, Type+Price+Add on second row -->
          <div class="flex flex-col gap-3 md:hidden">
            <input
              id="input_name_mobile"
              autocomplete="off"
              ref="input_name"
              required
              v-model="input.name"
              type="text"
              placeholder="Name"
              class="gfield"
            />
            <div class="flex gap-3">
              <div class="sel-wrap flex-1">
                <select id="input_type_mobile" v-model="input.type" class="gfield">
                  <option disabled :value="null">Type</option>
                  <option v-for="(t, i) in types" :key="i" :value="t.value">{{ t.text }}</option>
                </select>
              </div>
              <input
                id="input_price_mobile"
                autocomplete="off"
                required
                v-model="priceInput"
                type="text"
                placeholder="Price"
                class="gfield flex-1"
                @input="calculatePrice"
                @blur="formatPriceInput"
                inputmode="decimal"
                @keypress="allowPrice"
              />
            </div>
            <button class="gbtn accent w-full" type="submit" aria-label="Add item">
              <PlusIcon class="w-6 h-6 shrink-0" />
            </button>
          </div>
        </div>
      </form>
    </div>
    <!-- /shared glass card -->

    <!-- Total -->
    <div
      class="max-w-[720px] mx-auto my-3 px-2 flex justify-end font-bold text-[15px]"
      style="color: var(--ink)"
      v-if="lists.length > 0"
    >
      Total: {{ formatPrice(lists.reduce((agg, curr) => agg + (curr.price || 0), 0)) }}
    </div>

    <!-- Report -->
    <div class="max-w-[720px] mx-auto my-4 px-2 flex justify-center" v-if="lists.length > 0">
      <button class="gbtn accent px-8" :disabled="sheetStatus === 'sending'" @click="report">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>
        Report &amp; Copy
      </button>
    </div>

    <!-- Report Table -->
    <div class="glass rounded-[28px] overflow-hidden mt-4 max-w-[720px] mx-auto" v-if="showReport">
      <table class="table w-full">
        <thead>
          <tr
            style="
              background: rgba(255, 255, 255, 0.4);
              border-bottom: 1px solid rgba(0, 0, 0, 0.06);
            "
          >
            <th>Name</th>
            <th class="text-right">Total</th>
            <th>Type</th>
            <th>Store</th>
            <th>Date</th>
            <th class="text-right" :key="'mem-' + i" v-for="(mem, i) in persons">
              {{ mem.name }}<br /><span class="font-normal text-xs opacity-60"
                >{{ mem.percentage }}%</span
              >
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            :key="item.key"
            v-for="item in sortedReportData"
            class="hover:bg-white/30 transition-colors"
            style="border-bottom: 1px solid rgba(0, 0, 0, 0.04)"
          >
            <td>{{ item.value }}</td>
            <td class="text-right font-semibold">{{ formatPrice(item.priceSum) }}</td>
            <td>
              <span class="gpill">{{ optionValue(item.key as string, types) }}</span>
            </td>
            <td class="text-[13px]" style="color: var(--ink-dim)">
              {{ optionValue(store || '', stores) }}
            </td>
            <td class="text-[13px] whitespace-nowrap" style="color: var(--ink-dim)">
              {{ formatDate(billDate) }}
            </td>
            <td class="text-right" :key="'priceMem-' + i" v-for="(mem, i) in item.priceMembers">
              {{ formatPrice(mem.price) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div
      v-if="showReport"
      class="max-w-[720px] mx-auto mt-3 flex items-center justify-center gap-2"
    >
      <button
        type="button"
        class="gbtn accent"
        :disabled="sheetStatus === 'sending' || sheetStatus === 'sent' || !!sendBlockedReason"
        @click="sendReport"
      >
        {{
          sheetStatus === 'sending'
            ? 'Sending…'
            : sheetStatus === 'sent'
              ? 'Sent ✓'
              : 'Send to Sheet'
        }}
      </button>
      <button
        v-if="sheetUrl"
        type="button"
        class="gbtn icon-only dim"
        aria-label="Sheet settings"
        title="Sheet settings"
        @click="openSheetConnect"
      >
        <Cog6ToothIcon class="w-5 h-5" />
      </button>
    </div>
    <p
      v-if="showReport && (sendBlockedReason || sheetMessage)"
      class="max-w-[720px] mx-auto mt-2 text-sm text-center"
      role="status"
      :style="{
        color:
          sheetStatus === 'sent'
            ? 'var(--success)'
            : sheetStatus === 'error'
              ? 'var(--danger)'
              : 'var(--ink-dim)'
      }"
    >
      {{ sheetMessage || sendBlockedReason }}
    </p>

    <div v-show="showToast" class="toast toast-center">
      <div
        class="glass"
        style="
          border-radius: 999px;
          padding: 12px 22px;
          color: var(--success);
          font-weight: 600;
          font-size: 14px;
        "
      >
        <span>Report data is copied</span>
      </div>
    </div>
  </div>
  <!-- TEMP glass-bg close, moved in later task -->
</template>
<script lang="ts">
import { loadPeople, savePeople, type Person } from '@/utils/peopleSettings'
import { findOptionText, STORES, TYPES, type Option } from '@/utils/options'
import {
  buildReportRows,
  computeReports,
  formatReportDate,
  toClipboardText,
  type Report,
  type ReportItem
} from '@/utils/report'
import {
  loadSheetUrl,
  saveSheetUrl,
  clearSheetUrl,
  sendToSheet,
  monthTabName,
  type SheetRow
} from '@/utils/sheetSync'

type Input = ReportItem

interface ReportGroup {
  [key: string]: Report
}

const defaultInput = {
  type: null,
  price: null
} as Input

interface TypeIndex {
  [key: string]: number
}

export default defineComponent({
  name: 'BisetView',
  data() {
    return {
      store: null as string | null,
      billDate: new Date().toLocaleDateString('en-CA'),
      input: Object.assign({}, defaultInput),
      priceInput: '',
      lists: [
        // mock data
        // { name: 'foo', type: 'week2', price: 599.75 },
        // { name: 'bar', type: 'week1', price: 123.25 },
        // { name: 'far', type: 'personal', price: 100.50 },
      ] as Input[],
      types: TYPES,
      stores: STORES,
      persons: loadPeople() ?? ([] as Person[]),
      sheetUrl: loadSheetUrl(),
      sheetStatus: 'idle' as 'idle' | 'sending' | 'sent' | 'error',
      sheetMessage: '',
      reportRows: [] as SheetRow[],
      payer: 0,
      reportData: {} as ReportGroup,
      showToast: false
    }
  },
  computed: {
    showReport(): boolean {
      return Object.keys(this.reportData).length !== 0
    },
    storeValidate(): boolean {
      return this.store === null
    },
    typeIndex(): TypeIndex {
      return this.types.reduce((agg, curr, i) => {
        agg[curr.value] = i
        return agg
      }, {} as TypeIndex)
    },
    sendBlockedReason(): string {
      if (this.persons.length !== 2) return 'Your sheet template has columns for 2 people'
      if (!this.billDate) return 'Pick a bill date first'
      return ''
    },
    sortedReportData(): Report[] {
      let sorted = [] as Report[]

      Object.keys(this.reportData).forEach((key) => {
        sorted[this.typeIndex[key]] = this.reportData[key]
      })

      return sorted.filter((v) => v != null)
    }
  },
  mounted() {
    if (this.persons.length === 0) this.openPeople()
  },
  created() {
    const state = history.state as {
      scannedItems?: Array<{ name: string; type: string | null; price: number }>
      scannedDate?: string | null
      scannedStore?: string | null
    }
    if (state?.scannedItems?.length) {
      this.lists.push(...state.scannedItems)
      if (state.scannedDate) this.billDate = state.scannedDate
      if (state.scannedStore) this.store = state.scannedStore
      history.replaceState({}, '')
    }
  },
  methods: {
    reset() {
      this.lists = []
      this.input = Object.assign({}, defaultInput)
      this.reportData = Object.assign({}, {} as ReportGroup)
      this.billDate = new Date().toLocaleDateString('en-CA')
    },
    addItem(e: Event) {
      if (!this.input.name || !this.input.price) {
        return
      }
      this.lists.push(Object.assign({}, this.input))
      this.input = Object.assign({}, defaultInput)
      this.priceInput = ''
      e.preventDefault()

      ;(this.$refs.input_name as HTMLInputElement).focus()
    },
    async sendReport() {
      if (!this.sheetUrl) return this.openSheetConnect()
      if (this.sheetStatus === 'sending' || this.sheetStatus === 'sent' || this.sendBlockedReason)
        return
      // bill date and store are read now, so edits made after Report & Copy are what gets sent
      const store = this.optionValue(this.store || '', this.stores)
      const rows = this.reportRows.map((r, i) => [
        i === 0 ? this.billDate : '',
        ...r.slice(1, 4),
        store,
        ...r.slice(5)
      ])
      this.sheetStatus = 'sending'
      this.sheetMessage = ''
      try {
        const res = await sendToSheet(this.sheetUrl, { tab: monthTabName(this.billDate), rows })
        this.sheetStatus = 'sent'
        this.sheetMessage = `Sent ${res.count} row${res.count === 1 ? '' : 's'} to ${res.tab}${res.created ? ' (new tab)' : ''} ✓`
      } catch (err) {
        this.sheetStatus = 'error'
        this.sheetMessage = err instanceof Error ? err.message : String(err)
      }
    },
    openSheetConnect() {
      const modal = this.$refs.sheetConnect as { open: (current: string | null) => void }
      modal.open(this.sheetUrl)
    },
    onSheetSaved(url: string) {
      saveSheetUrl(url)
      this.sheetUrl = url
    },
    onSheetDisconnected() {
      clearSheetUrl()
      this.sheetUrl = null
    },
    openPeople() {
      const setup = this.$refs.peopleSetup as { open: (current: Person[] | null) => void }
      setup.open(this.persons.length ? this.persons : null)
    },
    onPeopleSaved(people: Person[]) {
      savePeople(people)
      this.persons = people
      this.payer = 0
      this.reportData = {} // report columns depend on the people
    },
    removeItem(index: number) {
      this.lists.splice(index, 1)
    },
    formatPrice(p: number | null): string {
      return (p || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })
    },
    allowPrice(e: KeyboardEvent) {
      // Allow only digits, decimal point, and minus sign
      const key = e.key
      const isAllowed =
        /^[0-9.-]$/.test(key) ||
        key === 'Backspace' ||
        key === 'ArrowLeft' ||
        key === 'ArrowRight' ||
        key === 'Tab' ||
        key === 'Enter' // submit the form

      // Prevent multiple decimal points
      if (key === '.' && this.priceInput.includes('.')) {
        e.preventDefault()
        return
      }

      // Prevent multiple minus signs
      if (key === '-' && this.priceInput.includes('-')) {
        e.preventDefault()
        return
      }

      // Only allow minus at the beginning or after digits (for subtraction)
      if (key === '-' && this.priceInput !== '' && !this.priceInput.match(/\d$/)) {
        e.preventDefault()
        return
      }

      if (!isAllowed) {
        e.preventDefault()
      }
    },
    calculatePrice() {
      // Replace all non-digits, decimal points, and minus signs
      const cleanInput = this.priceInput.replace(/[^\d.-]/g, '')

      // Handle calculation with decimals
      if (cleanInput.includes('-')) {
        const parts = cleanInput.split('-')
        console.log(parts)
        if (parts.length === 2) {
          const firstNum = parseFloat(parts[0]) || 0
          const secondNum = parseFloat(parts[1]) || 0
          this.input.price = firstNum - secondNum
        } else {
          this.input.price = parseFloat(cleanInput) || 0
        }
      } else {
        this.input.price = parseFloat(cleanInput) || 0
      }

      // Handle NaN
      if (isNaN(this.input.price)) {
        this.input.price = 0
      }
    },
    formatPriceInput() {
      if (this.priceInput === '') {
        this.input.price = null
        return
      }

      if (this.input.price) {
        this.priceInput = this.formatPrice(this.input.price)
      }
    },
    report() {
      // validate store
      const storeSelect = this.$refs.store as HTMLSelectElement
      if (this.store === null) {
        storeSelect.focus()
        return
      }

      const computed = computeReports(this.lists, this.persons, this.payer, this.types)
      this.reportData = computed.reduce((agg: ReportGroup, report: Report) => {
        agg[report.key] = report
        return agg
      }, {} as ReportGroup)

      // copy data
      const rows = buildReportRows(this.sortedReportData, {
        billDate: this.billDate,
        storeText: this.optionValue(this.store as string, this.stores),
        typeText: (key) => this.optionValue(key, this.types)
      })
      this.reportRows = rows
      this.sheetStatus = 'idle'
      this.sheetMessage = ''
      const excelData = toClipboardText(rows, this.formatDate)
      const { copy } = useClipboard()

      copy(excelData).then(() => {
        this.showToast = true
        setTimeout(() => {
          this.showToast = false
        }, 2000)
      })
    },
    optionValue(k: string, o: Option[]): string {
      return findOptionText(k, o)
    },
    formatDate(date: string): string {
      return formatReportDate(date)
    }
  }
})
</script>
