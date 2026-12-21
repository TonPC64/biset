<script setup lang="ts">
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { onUnmounted } from 'vue'

let updateCheckInterval: ReturnType<typeof setInterval> | undefined

const { needRefresh, updateServiceWorker } = useRegisterSW({
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return

    // Check for a new deployment periodically while the app remains open.
    updateCheckInterval = setInterval(() => registration.update(), 60 * 60 * 1000)
  }
})

onUnmounted(() => {
  if (updateCheckInterval) clearInterval(updateCheckInterval)
})
</script>

<template>
  <div class="glass-bg">
    <div class="max-w-3xl mx-auto px-4 py-6">
      <router-view></router-view>
    </div>

    <div
      v-if="needRefresh"
      class="fixed bottom-4 left-4 right-4 z-50 mx-auto flex max-w-md items-center justify-between gap-4 rounded-2xl bg-white/95 p-4 shadow-xl ring-1 ring-black/10"
      role="status"
    >
      <span class="text-sm font-semibold" style="color: var(--ink)">New version available</span>
      <button class="gbtn accent shrink-0" @click="updateServiceWorker(true)">Update</button>
    </div>
  </div>
</template>
