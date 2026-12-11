/**
 * Prospekt-Import als Hintergrund-Job: läuft auf Modulebene weiter, auch wenn das Sheet geschlossen
 * oder der Tab gewechselt wird. Die globale Meldung (app/DealImportNotice) zeigt Fortschritt und
 * am Ende "fertig analysiert" mit Sprung zu den Angeboten.
 */
import { useSyncExternalStore } from 'react'
import { aiErrorText } from '../../ui/kit'
import { importDealsFromFiles, type DealImportProgress, type DealImportResult } from './dealService'

export type DealImportJob =
  | { status: 'idle' }
  | { status: 'running'; fileName: string; progress: DealImportProgress; startedAt: number }
  | { status: 'done'; fileName: string; result: DealImportResult; finishedAt: number }
  | { status: 'error'; fileName: string; message: string; finishedAt: number }

let job: DealImportJob = { status: 'idle' }
const listeners = new Set<() => void>()

function set(next: DealImportJob) {
  job = next
  listeners.forEach((l) => l())
}

export function getDealImportJob() {
  return job
}

export function useDealImportJob(): DealImportJob {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => job,
  )
}

export const isDealImportRunning = () => job.status === 'running'

/** Startet den Import im Hintergrund. Gibt false zurück, wenn schon einer läuft. */
export function startDealImport(files: File[]): boolean {
  if (job.status === 'running') return false
  const fileName = files.length === 1 ? files[0].name : `${files.length} Dateien`
  const startedAt = Date.now()
  set({ status: 'running', fileName, progress: { text: 'Öffne den Prospekt …' }, startedAt })
  importDealsFromFiles(files, (progress) => {
    if (job.status === 'running') set({ ...job, progress })
  })
    .then((result) => set({ status: 'done', fileName, result, finishedAt: Date.now() }))
    .catch((e) => set({ status: 'error', fileName, message: aiErrorText(e), finishedAt: Date.now() }))
  return true
}

/** Meldung weggeklickt / angesehen. */
export function dismissDealImport() {
  if (job.status !== 'running') set({ status: 'idle' })
}
