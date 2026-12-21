<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { isValidSheetUrl, testSheetConnection } from '@/utils/sheetSync'

const emit = defineEmits<{ save: [url: string]; disconnect: [] }>()
const dialog = ref<HTMLDialogElement>()
const url = ref('')
const connected = ref(false)
const testing = ref(false)
const testMessage = ref('')
const testOk = ref(false)

const valid = computed(() => isValidSheetUrl(url.value))
const hint = computed(() =>
  url.value.trim() && !valid.value
    ? 'Paste the Web app URL from Apps Script — it starts with https://script.google.com/macros/s/ and ends with /exec'
    : ''
)

async function open(current: string | null) {
  url.value = current ?? ''
  connected.value = !!current
  testMessage.value = ''
  await nextTick()
  if (!dialog.value?.open) dialog.value?.showModal()
}
defineExpose({ open })

async function test() {
  testing.value = true
  testMessage.value = ''
  try {
    testMessage.value = `Connected to ${await testSheetConnection(url.value)}`
    testOk.value = true
  } catch (err) {
    testMessage.value = err instanceof Error ? err.message : String(err)
    testOk.value = false
  } finally {
    testing.value = false
  }
}

function save() {
  if (!valid.value) return
  emit('save', url.value.trim())
  dialog.value?.close()
}

function disconnect() {
  emit('disconnect')
  dialog.value?.close()
}
</script>

<template>
  <dialog
    ref="dialog"
    class="modal modal-bottom sm:modal-middle"
    aria-labelledby="sheet_connect_title"
  >
    <form class="modal-box glass rounded-[28px]" @submit.prevent="save">
      <h3 id="sheet_connect_title" class="font-bold text-lg" style="color: var(--ink)">
        Connect Google Sheet
      </h3>
      <p class="text-sm mt-1 mb-4" style="color: var(--ink-dim)">
        Paste the Web app URL of the Biset script in your sheet.
        <a
          href="https://github.com/TonPC64/biset/blob/main/docs/google-sheets.md"
          target="_blank"
          rel="noopener"
          style="color: var(--accent)"
          >Setup guide</a
        >. Saved on this device only — anyone with this URL can add rows to your sheet.
      </p>
      <input
        v-model="url"
        name="sheet_url"
        aria-label="Script URL"
        type="url"
        placeholder="https://script.google.com/macros/s/…/exec"
        autocomplete="off"
        class="gfield w-full"
      />
      <p
        class="text-sm mt-2 min-h-5"
        role="status"
        :style="{ color: hint || (testMessage && !testOk) ? 'var(--danger)' : 'var(--success)' }"
      >
        {{ hint || testMessage }}
      </p>
      <div class="modal-action flex-wrap">
        <button v-if="connected" type="button" class="gbtn danger mr-auto" @click="disconnect">
          Disconnect
        </button>
        <button type="button" class="gbtn dim" @click="dialog?.close()">Cancel</button>
        <button type="button" class="gbtn dim" :disabled="!valid || testing" @click="test">
          {{ testing ? 'Testing…' : 'Test' }}
        </button>
        <button type="submit" class="gbtn accent" :disabled="!valid">Save</button>
      </div>
    </form>
  </dialog>
</template>
