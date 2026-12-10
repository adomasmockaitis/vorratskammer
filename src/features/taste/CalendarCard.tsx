import { useMemo } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { SLOT_LABELS, SLOT_ORDER, todayISO } from '../../lib/dates'
import type { ISODate, Macros, MealLog } from '../../types'
import { Card, IconButton, cx } from '../../ui/kit'
import { buildMonthGrid, formatIntDE, formatLongDate, formatMonthYear } from './dateUtils'
import { PhotoThumb } from './photoHelpers'

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

export function CalendarCard({
  meals,
  selectedDate,
  viewYear,
  viewMonth,
  onChangeMonth,
  onSelectDate,
  trackingEnabled,
  macroGoals,
}: {
  meals: MealLog[]
  selectedDate: ISODate
  viewYear: number
  viewMonth: number
  onChangeMonth: (year: number, month: number) => void
  onSelectDate: (iso: ISODate) => void
  trackingEnabled: boolean
  macroGoals?: Macros
}) {
  const today = todayISO()
  const kcalGoal = trackingEnabled && macroGoals?.kcal ? macroGoals.kcal : undefined

  const byDate = useMemo(() => {
    const map = new Map<ISODate, { meals: MealLog[]; kcal: number; protein: number }>()
    for (const m of meals) {
      const entry = map.get(m.date) ?? { meals: [], kcal: 0, protein: 0 }
      entry.meals.push(m)
      entry.kcal += m.macros.kcal
      entry.protein += m.macros.protein
      map.set(m.date, entry)
    }
    return map
  }, [meals])

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth])

  const selectedEntry = byDate.get(selectedDate)
  const selectedMeals = useMemo(() => {
    if (!selectedEntry) return []
    return [...selectedEntry.meals].sort((a, b) => {
      const sa = SLOT_ORDER.indexOf(a.slot)
      const sb = SLOT_ORDER.indexOf(b.slot)
      return sa !== sb ? sa - sb : a.loggedAt - b.loggedAt
    })
  }, [selectedEntry])

  function shiftMonth(delta: number) {
    const d = new Date(viewYear, viewMonth + delta, 1, 12, 0, 0)
    onChangeMonth(d.getFullYear(), d.getMonth())
  }

  return (
    <Card className="animate-rise p-5 [animation-delay:60ms]">
      <div className="flex items-center justify-between gap-2">
        <IconButton label="Vorheriger Monat" onClick={() => shiftMonth(-1)} className="size-9">
          <ChevronLeft className="size-4" />
        </IconButton>
        <h2 className="text-[16px] font-bold capitalize">{formatMonthYear(viewYear, viewMonth)}</h2>
        <IconButton label="Nächster Monat" onClick={() => shiftMonth(1)} className="size-9">
          <ChevronRight className="size-4" />
        </IconButton>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((wd) => (
          <span key={wd} className="pb-1 text-[11px] font-semibold text-ink-3">
            {wd}
          </span>
        ))}

        {cells.map((iso, idx) => {
          if (!iso) return <div key={`empty-${idx}`} className="h-10" />
          const dayNum = Number(iso.slice(-2))
          const info = byDate.get(iso)
          const isToday = iso === today
          const isSelected = iso === selectedDate

          let dotOpacity = 0
          if (info && info.meals.length > 0) {
            if (kcalGoal) {
              const ratio = info.kcal / kcalGoal
              dotOpacity = ratio >= 0.85 ? 1 : ratio >= 0.55 ? 0.72 : ratio >= 0.25 ? 0.45 : 0.28
            } else {
              dotOpacity = info.meals.length >= 3 ? 1 : info.meals.length === 2 ? 0.65 : 0.35
            }
          }

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelectDate(iso)}
              className={cx(
                'tap flex h-10 flex-col items-center justify-center rounded-xl transition-colors',
                isSelected
                  ? 'bg-terra text-white'
                  : isToday
                    ? 'ring-1.5 ring-terra text-ink'
                    : 'text-ink hover:bg-card-2',
              )}
            >
              <span className="num text-[13px] leading-none font-semibold">{dayNum}</span>
              <span
                className="mt-1 size-1.5 rounded-full"
                style={{
                  background: isSelected ? 'currentColor' : 'var(--vk-terra)',
                  opacity: info ? (isSelected ? 0.9 : dotOpacity) : 0,
                }}
              />
            </button>
          )
        })}
      </div>

      <div className="mt-4 border-t border-line pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[13px] font-bold text-ink">{formatLongDate(selectedDate)}</p>
          {selectedEntry && (
            <p className="num text-[12px] font-semibold text-ink-3">
              {formatIntDE(selectedEntry.kcal)} kcal · {Math.round(selectedEntry.protein)} g P
            </p>
          )}
        </div>

        {selectedMeals.length === 0 ? (
          <p className="mt-2 text-[13px] text-ink-3">Keine Mahlzeiten an diesem Tag eingetragen.</p>
        ) : (
          <div className="mt-2.5 divide-y divide-line rounded-2xl border border-line bg-bg">
            {selectedMeals.map((m) => (
              <div key={m.id ?? `${m.loggedAt}-${m.title}`} className="flex items-center gap-3 px-3.5 py-2.5">
                {m.photoId != null && (
                  <PhotoThumb photoId={m.photoId} alt={m.title} className="size-11 shrink-0 rounded-xl" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-ink">{m.title}</p>
                  <p className="text-[12px] text-ink-3">
                    {SLOT_LABELS[m.slot]}
                    {m.guest ? ' · Gäste' : ''}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="num text-[13px] font-bold text-ink">{Math.round(m.macros.kcal)} kcal</p>
                  <p className="num text-[11px] font-semibold text-sage">{Math.round(m.macros.protein)} g P</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  )
}
