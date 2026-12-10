import { DAY_MS, todayISO } from '../../lib/dates'
import type { ISODate } from '../../types'

export function parseISO(iso: ISODate): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0)
}

export function addDaysISO(iso: ISODate, delta: number): ISODate {
  const d = parseISO(iso)
  d.setDate(d.getDate() + delta)
  return todayISO(d)
}

export function diffDaysISO(a: ISODate, b: ISODate): number {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / DAY_MS)
}

export function startOfWeekISO(iso: ISODate): ISODate {
  const d = parseISO(iso)
  const offset = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - offset)
  return todayISO(d)
}

export function formatShortDate(iso: ISODate): string {
  return parseISO(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })
}

export function formatLongDate(iso: ISODate): string {
  return parseISO(iso).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
}

export function formatMonthYear(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1, 12, 0, 0).toLocaleDateString('de-DE', {
    month: 'long',
    year: 'numeric',
  })
}

export function formatIntDE(n: number): string {
  return Math.round(n).toLocaleString('de-DE')
}

export function formatEuroDE(n: number): string {
  return `${n.toFixed(2).replace('.', ',')} €`
}

export function niceCeil(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 100
  const step = value <= 100 ? 20 : value <= 300 ? 50 : value <= 1200 ? 100 : value <= 3000 ? 250 : 500
  return Math.ceil(value / step) * step
}

export function buildMonthGrid(year: number, monthIndex: number): (ISODate | null)[] {
  const firstDay = new Date(year, monthIndex, 1, 12, 0, 0)
  const leadingEmpty = (firstDay.getDay() + 6) % 7
  const daysInMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0).getDate()
  const cells: (ISODate | null)[] = new Array<null>(leadingEmpty).fill(null)
  const mm = String(monthIndex + 1).padStart(2, '0')
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(`${year}-${mm}-${String(day).padStart(2, '0')}`)
  }
  return cells
}
