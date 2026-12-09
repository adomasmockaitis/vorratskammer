import type { ISODate, MealSlot } from '../types'

export function todayISO(d = new Date()): ISODate {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Mahlzeiten-Slot nach Uhrzeit. */
export function slotForTime(d = new Date()): MealSlot {
  const h = d.getHours() + d.getMinutes() / 60
  if (h >= 4.5 && h < 10.5) return 'fruehstueck'
  if (h >= 11 && h < 15) return 'mittag'
  if (h >= 17 && h < 22) return 'abend'
  return 'snack'
}

export const SLOT_LABELS: Record<MealSlot, string> = {
  fruehstueck: 'Frühstück',
  mittag: 'Mittag',
  abend: 'Abend',
  snack: 'Snacks',
}
export const SLOT_ORDER: MealSlot[] = ['fruehstueck', 'mittag', 'abend', 'snack']

export const DAY_MS = 86_400_000

export function daysUntil(ts: number, now = Date.now()) {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  const target = new Date(ts)
  target.setHours(0, 0, 0, 0)
  return Math.round((target.getTime() - start.getTime()) / DAY_MS)
}

export function relativeDays(ts: number) {
  const d = daysUntil(ts)
  if (d < 0) return `seit ${-d} T abgelaufen`
  if (d === 0) return 'heute'
  if (d === 1) return 'morgen'
  return `in ${d} Tagen`
}

export function greeting(d = new Date()) {
  const h = d.getHours()
  if (h < 5) return 'Späte Runde'
  if (h < 11) return 'Guten Morgen'
  if (h < 17) return 'Hallo'
  return 'Guten Abend'
}
