// Backup file format + restore planning. Pure functions: no Supabase here.
//
// A backup is a full snapshot of the user's own rows (archived and secret
// included). `user_id` is never written to the file, so a restore always lands
// on the signed-in account (the column defaults to auth.uid() on insert).

export const BACKUP_APP = 'todolist'
export const BACKUP_VERSION = 1

const FIELDS = {
  categories: ['id', 'name', 'color', 'is_secret', 'created_at'],
  todos: [
    'id',
    'title',
    'description',
    'status',
    'completed_date',
    'priority',
    'due_date',
    'category_id',
    'weight',
    'position',
    'archived_at',
    'created_at',
    'updated_at',
  ],
  subtasks: ['id', 'todo_id', 'title', 'is_done', 'position', 'created_at'],
}

function pick(row, fields) {
  const out = {}
  for (const f of fields) if (row[f] !== undefined) out[f] = row[f]
  return out
}

export function buildBackup({ categories, todos, subtasks }) {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exported_at: new Date().toISOString(),
    data: {
      categories: categories.map((r) => pick(r, FIELDS.categories)),
      todos: todos.map((r) => pick(r, FIELDS.todos)),
      subtasks: subtasks.map((r) => pick(r, FIELDS.subtasks)),
    },
  }
}

const isStr = (v) => typeof v === 'string' && v.length > 0

// Throws an Error with a user-facing message if the file isn't a usable backup.
export function parseBackup(text) {
  let json
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('This file is not valid JSON.')
  }
  if (!json || json.app !== BACKUP_APP || !json.data) {
    throw new Error('This is not a Todo List backup file.')
  }
  if (typeof json.version !== 'number' || json.version > BACKUP_VERSION) {
    throw new Error('This backup was made by a newer version of the app.')
  }

  const { categories = [], todos = [], subtasks = [] } = json.data
  if (![categories, todos, subtasks].every(Array.isArray)) {
    throw new Error('The backup file is damaged.')
  }
  const valid =
    categories.every((c) => isStr(c?.id) && isStr(c?.name)) &&
    todos.every((t) => isStr(t?.id) && isStr(t?.title)) &&
    subtasks.every((s) => isStr(s?.id) && isStr(s?.todo_id) && isStr(s?.title))
  if (!valid) throw new Error('The backup file is damaged.')

  return {
    exportedAt: json.exported_at ?? null,
    categories: categories.map((r) => pick(r, FIELDS.categories)),
    todos: todos.map((r) => pick(r, FIELDS.todos)),
    subtasks: subtasks.map((r) => pick(r, FIELDS.subtasks)),
  }
}

// Turns a parsed backup into the rows to upsert, given the user's current
// categories. Restore is a merge: rows are upserted by id, nothing is deleted.
//
// Categories need care because of two constraints: unique (user_id, name) and
// at most one secret category per user. A backup category whose name already
// exists — or a secret one when a secret category already exists — is mapped
// onto the existing category instead of being written, and its todos follow.
export function planRestore(backup, existingCategories) {
  const byName = new Map(existingCategories.map((c) => [c.name, c]))
  const existingSecret = existingCategories.find((c) => c.is_secret) ?? null

  const categoryIdMap = new Map()
  const categories = []
  for (const c of backup.categories) {
    const match = byName.get(c.name) ?? (c.is_secret ? existingSecret : null)
    if (match) {
      categoryIdMap.set(c.id, match.id)
    } else {
      categoryIdMap.set(c.id, c.id)
      categories.push(c)
    }
  }

  const knownCategoryIds = new Set(existingCategories.map((c) => c.id))
  const todos = backup.todos.map((t) => {
    if (!t.category_id) return t
    const mapped = categoryIdMap.get(t.category_id)
    const categoryId = mapped ?? (knownCategoryIds.has(t.category_id) ? t.category_id : null)
    return { ...t, category_id: categoryId }
  })

  // A subtask whose todo isn't in the file would fail the foreign key.
  const todoIds = new Set(todos.map((t) => t.id))
  const subtasks = backup.subtasks.filter((s) => todoIds.has(s.todo_id))

  return { categories, todos, subtasks }
}
