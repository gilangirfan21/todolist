<script setup>
import { computed, ref } from 'vue'
import { useBackupStore } from '../stores/backup'
import { parseBackup } from '../lib/backup'
import AppHeader from '../components/layout/AppHeader.vue'
import BaseButton from '../components/ui/BaseButton.vue'
import ConfirmDialog from '../components/ui/ConfirmDialog.vue'
import BaseIcon from '../components/icons/BaseIcon.vue'

const backupStore = useBackupStore()

const message = ref(null) // { type: 'success' | 'error', text }

function countsText({ categories, todos, subtasks }) {
  const n = (count, one, many) => `${count} ${count === 1 ? one : many}`
  return [
    n(todos.length, 'todo', 'todos'),
    n(subtasks.length, 'subtask', 'subtasks'),
    n(categories.length, 'category', 'categories'),
  ].join(', ')
}

async function handleDownload() {
  message.value = null
  try {
    const data = await backupStore.downloadBackup()
    message.value = { type: 'success', text: `Backup downloaded: ${countsText(data)}.` }
  } catch (err) {
    message.value = { type: 'error', text: `Backup failed: ${err.message}` }
  }
}

const fileInput = ref(null)
const pendingBackup = ref(null)
const isConfirmOpen = ref(false)

async function handleFileSelected(event) {
  message.value = null
  const file = event.target.files?.[0]
  event.target.value = '' // allow picking the same file again
  if (!file) return
  try {
    pendingBackup.value = parseBackup(await file.text())
    isConfirmOpen.value = true
  } catch (err) {
    message.value = { type: 'error', text: err.message }
  }
}

const confirmMessage = computed(() => {
  const b = pendingBackup.value
  if (!b) return ''
  const when = b.exportedAt ? ` from ${new Date(b.exportedAt).toLocaleString()}` : ''
  return (
    `Restore the backup${when} (${countsText(b)})? ` +
    'Items that also exist now are overwritten with the backup version, deleted ones come back, ' +
    'and anything created after the backup is kept.'
  )
})

async function confirmRestore() {
  const backup = pendingBackup.value
  pendingBackup.value = null
  if (!backup) return
  try {
    const written = await backupStore.restoreBackup(backup)
    message.value = { type: 'success', text: `Restore complete: ${countsText(written)}.` }
  } catch (err) {
    message.value = {
      type: 'error',
      text: `Restore failed: ${err.message}. Nothing is deleted by a restore, so it's safe to try again.`,
    }
  }
}
</script>

<template>
  <div class="min-h-screen bg-white dark:bg-slate-950">
    <div class="mx-auto max-w-2xl">
      <AppHeader />
      <main class="space-y-4 p-4">
        <h1 class="text-lg font-semibold text-slate-900 dark:text-slate-100">Backup &amp; restore</h1>

        <section class="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
          <div>
            <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Backup</h2>
            <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Download all your todos, subtasks and categories as a JSON file, including archived and
              secret ones.
            </p>
          </div>
          <BaseButton :disabled="backupStore.busy" @click="handleDownload">
            <BaseIcon name="arrow-down-tray" size="sm" /> Download backup
          </BaseButton>
        </section>

        <section class="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
          <div>
            <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Restore</h2>
            <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Load a backup file. Restoring merges it into your current data: nothing is deleted.
            </p>
          </div>
          <input ref="fileInput" type="file" accept=".json,application/json" class="hidden" @change="handleFileSelected" />
          <BaseButton variant="secondary" :disabled="backupStore.busy" @click="fileInput.click()">
            <BaseIcon name="arrow-up-tray" size="sm" /> Choose backup file
          </BaseButton>
        </section>

        <p v-if="backupStore.busy" class="text-sm text-slate-500 dark:text-slate-400">Working…</p>
        <p
          v-else-if="message"
          class="text-sm"
          :class="message.type === 'error' ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'"
        >
          {{ message.text }}
        </p>
      </main>

      <ConfirmDialog
        v-model="isConfirmOpen"
        title="Restore backup"
        :message="confirmMessage"
        confirm-label="Restore"
        :danger="false"
        @confirm="confirmRestore"
      />
    </div>
  </div>
</template>
