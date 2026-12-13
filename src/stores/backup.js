import { defineStore } from 'pinia'
import { ref } from 'vue'
import * as backupService from '../services/backupService'
import * as categoryService from '../services/categoryService'
import { buildBackup, planRestore } from '../lib/backup'
import { downloadFile } from '../lib/download'
import { todayStr } from '../lib/date'
import { useTodoStore } from './todos'
import { useCategoryStore } from './categories'
import { useSubtaskStore } from './subtasks'

export const useBackupStore = defineStore('backup', () => {
  const busy = ref(false)

  async function downloadBackup() {
    busy.value = true
    try {
      const backup = buildBackup(await backupService.fetchBackupData())
      downloadFile(
        `todolist-backup-${todayStr()}.json`,
        JSON.stringify(backup, null, 2),
        'application/json',
      )
      return backup.data
    } finally {
      busy.value = false
    }
  }

  // `backup` is the result of parseBackup(). Returns the rows actually written.
  async function restoreBackup(backup) {
    busy.value = true
    try {
      const existing = await categoryService.fetchCategories()
      const plan = planRestore(backup, existing)
      // Parents before children, for the foreign keys.
      await backupService.upsertRows('categories', plan.categories)
      await backupService.upsertRows('todos', plan.todos)
      await backupService.upsertRows('subtasks', plan.subtasks)

      await Promise.all([
        useCategoryStore().fetchCategories(),
        useTodoStore().fetchTodos(),
        useSubtaskStore().fetchSubtasks(),
      ])
      return plan
    } finally {
      busy.value = false
    }
  }

  return { busy, downloadBackup, restoreBackup }
})
