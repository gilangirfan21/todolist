import { supabase } from '../lib/supabase'

const TABLES = ['categories', 'todos', 'subtasks']
const CHUNK_SIZE = 500

// Raw rows of every table the user owns (RLS limits each select to them).
export async function fetchBackupData() {
  const results = await Promise.all(
    TABLES.map((table) => supabase.from(table).select('*').order('created_at')),
  )
  const failed = results.find((r) => r.error)
  if (failed) throw failed.error
  return Object.fromEntries(TABLES.map((table, i) => [table, results[i].data]))
}

// Insert-or-update by id. defaultToNull: false lets a column missing from a row
// fall back to its database default instead of being set to null.
export async function upsertRows(table, rows) {
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const { error } = await supabase
      .from(table)
      .upsert(rows.slice(i, i + CHUNK_SIZE), { onConflict: 'id', defaultToNull: false })
    if (error) throw error
  }
}
