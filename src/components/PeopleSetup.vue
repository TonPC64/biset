<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { UserPlusIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { type Person, validatePeople, MAX_PEOPLE, MIN_PEOPLE } from '@/utils/peopleSettings'

// `required`: first launch — the dialog can't be dismissed until valid people are saved
const props = defineProps<{ required: boolean }>()
const emit = defineEmits<{ save: [people: Person[]] }>()

const dialog = ref<HTMLDialogElement>()
const draft = ref<{ name: string; percentage: number | '' }[]>([])

const people = computed<Person[]>(() =>
  draft.value.map((p) => ({ name: p.name, percentage: p.percentage === '' ? NaN : p.percentage }))
)
const error = computed(() => validatePeople(people.value))

async function open(current: Person[] | null) {
  draft.value = current
    ? current.map((p) => ({ ...p }))
    : [
        { name: '', percentage: '' },
        { name: '', percentage: '' }
      ]
  await nextTick() // render the rows first so focus lands on the first name field
  if (!dialog.value?.open) dialog.value?.showModal()
}
defineExpose({ open })

let saved = false
function save() {
  if (error.value) return
  saved = true
  emit(
    'save',
    people.value.map((p) => ({ name: p.name.trim(), percentage: p.percentage }))
  )
  dialog.value?.close()
}

// Escape on first launch must not skip setup
function onCancel(e: Event) {
  if (props.required) e.preventDefault()
}
function onClose() {
  if (props.required && !saved) dialog.value?.showModal()
  saved = false
}
</script>

<template>
  <dialog
    ref="dialog"
    class="modal modal-bottom sm:modal-middle"
    aria-labelledby="people_setup_title"
    @cancel="onCancel"
    @close="onClose"
  >
    <form class="modal-box glass rounded-[28px]" @submit.prevent="save">
      <h3 id="people_setup_title" class="font-bold text-lg" style="color: var(--ink)">
        Set up people
      </h3>
      <p class="text-sm mt-1 mb-4" style="color: var(--ink-dim)">
        Who shares these expenses, and what share does each person pay? Saved on this device only.
      </p>

      <div class="flex flex-col gap-2">
        <div v-for="(p, i) in draft" :key="i" class="flex items-center gap-2">
          <input
            v-model="p.name"
            :name="`person_name_${i}`"
            :aria-label="`Person ${i + 1} name`"
            type="text"
            placeholder="Name"
            autocomplete="off"
            maxlength="20"
            class="gfield flex-1 min-w-0"
          />
          <div class="relative w-24 shrink-0">
            <input
              v-model.number="p.percentage"
              :name="`person_share_${i}`"
              :aria-label="`Person ${i + 1} share`"
              type="number"
              inputmode="numeric"
              min="1"
              max="99"
              step="1"
              placeholder="Share"
              class="gfield w-full text-right"
              style="padding-right: 28px"
            />
            <span
              class="absolute right-3 top-1/2 -translate-y-1/2 text-sm pointer-events-none"
              style="color: var(--ink-faint)"
              >%</span
            >
          </div>
          <button
            v-if="draft.length > MIN_PEOPLE"
            type="button"
            class="gbtn icon-only sm dim shrink-0"
            :aria-label="`Remove person ${i + 1}`"
            @click="draft.splice(i, 1)"
          >
            <XMarkIcon class="w-4 h-4" />
          </button>
        </div>
      </div>

      <button
        v-if="draft.length < MAX_PEOPLE"
        type="button"
        class="gbtn icon-only dim mt-3 mx-auto flex"
        aria-label="Add person"
        title="Add person"
        @click="draft.push({ name: '', percentage: '' })"
      >
        <UserPlusIcon class="w-5 h-5" />
      </button>

      <p
        class="text-sm mt-3 min-h-5"
        role="status"
        :style="{ color: error ? 'var(--danger)' : 'var(--success)' }"
      >
        {{ error ?? 'Total 100%' }}
      </p>

      <div class="modal-action">
        <button v-if="!required" type="button" class="gbtn dim" @click="dialog?.close()">
          Cancel
        </button>
        <button type="submit" class="gbtn accent" :disabled="!!error">Save</button>
      </div>
    </form>
  </dialog>
</template>
