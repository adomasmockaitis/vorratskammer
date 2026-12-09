import { ALL_TABLES, db } from '../db/db'
import { blobToBase64 } from './image'

const FORMAT = 'vorratskammer-backup'
const VERSION = 1

interface BlobMarker {
  __blob: true
  type: string
  data: string
}

async function serialize(v: unknown): Promise<unknown> {
  if (v instanceof Blob) return { __blob: true, type: v.type, data: await blobToBase64(v) } satisfies BlobMarker
  if (Array.isArray(v)) return Promise.all(v.map(serialize))
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) out[k] = await serialize(x)
    return out
  }
  return v
}

function deserialize(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(deserialize)
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    if (o.__blob === true) {
      const m = o as unknown as BlobMarker
      const bin = atob(m.data)
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      return new Blob([bytes], { type: m.type })
    }
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(o)) out[k] = deserialize(x)
    return out
  }
  return v
}

/** Vollständiger Export aller Tabellen inkl. Fotos (als Base64). */
export async function exportBackup(): Promise<Blob> {
  const tables: Record<string, unknown> = {}
  for (const t of ALL_TABLES) tables[t] = await serialize(await db.table(t).toArray())
  const payload = { format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), tables }
  await db.profile.update('me', { lastBackupAt: Date.now() })
  return new Blob([JSON.stringify(payload)], { type: 'application/json' })
}

export async function downloadBackup() {
  const blob = await exportBackup()
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `vorratskammer-backup-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

/** Ersetzt ALLE lokalen Daten durch das Backup. */
export async function importBackup(file: Blob): Promise<{ rows: number }> {
  const json = JSON.parse(await file.text())
  if (json?.format !== FORMAT || !json.tables) throw new Error('Das ist keine gültige Vorratskammer-Sicherung.')
  let rows = 0
  await db.transaction('rw', ALL_TABLES.map((t) => db.table(t)), async () => {
    for (const t of ALL_TABLES) {
      const data = json.tables[t]
      await db.table(t).clear()
      if (Array.isArray(data) && data.length) {
        await db.table(t).bulkAdd(deserialize(data) as object[])
        rows += data.length
      }
    }
  })
  return { rows }
}

/** true, wenn das letzte Backup > 30 Tage her ist und die Erinnerung nicht kürzlich weggeklickt wurde. */
export function backupDue(p: { lastBackupAt?: number; backupReminderDismissedAt?: number; createdAt: number }) {
  const month = 30 * 86_400_000
  const now = Date.now()
  const ref = p.lastBackupAt ?? p.createdAt
  if (now - ref < month) return false
  if (p.backupReminderDismissedAt && now - p.backupReminderDismissedAt < 7 * 86_400_000) return false
  return true
}
