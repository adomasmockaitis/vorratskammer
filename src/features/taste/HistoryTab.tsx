import { useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useProfile } from '../../app/useProfile'
import { db } from '../../db/db'
import { todayISO } from '../../lib/dates'
import type { ISODate } from '../../types'
import { SectionTitle, Segmented, Skeleton } from '../../ui/kit'
import { CalendarCard } from './CalendarCard'
import { MealSearchSection } from './MealSearchSection'
import { PhotoStripCard } from './PhotoStripCard'
import { TrendChartsCard, type HistoryRange } from './TrendChartsCard'
import { parseISO } from './dateUtils'

export function HistoryTab() {
  const profile = useProfile()
  const rawMeals = useLiveQuery(() => db.meals.toArray(), [])

  const meals = useMemo(() => {
    if (!rawMeals) return undefined
    return [...rawMeals].sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1
      return b.loggedAt - a.loggedAt
    })
  }, [rawMeals])

  const [range, setRange] = useState<HistoryRange>('30d')
  const [selectedDate, setSelectedDate] = useState<ISODate>(() => todayISO())
  const now = new Date()
  const [viewYear, setViewYear] = useState(now.getFullYear())
  const [viewMonth, setViewMonth] = useState(now.getMonth())
  const calendarRef = useRef<HTMLDivElement>(null)

  function handleSelectDayFromStrip(iso: ISODate) {
    const d = parseISO(iso)
    setSelectedDate(iso)
    setViewYear(d.getFullYear())
    setViewMonth(d.getMonth())
    calendarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  if (!meals) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-card" />
        <Skeleton className="h-80 w-full rounded-card" />
      </div>
    )
  }

  const trackingEnabled = Boolean(profile?.trackingEnabled)

  return (
    <div className="space-y-4">
      <Segmented<HistoryRange>
        value={range}
        onChange={setRange}
        options={[
          { value: '7d', label: '7T' },
          { value: '30d', label: '30T' },
          { value: '90d', label: '90T' },
          { value: 'all', label: 'Gesamt' },
        ]}
      />

      <TrendChartsCard
        meals={meals}
        range={range}
        trackingEnabled={trackingEnabled}
        macroGoals={profile?.macroGoals}
      />

      <div ref={calendarRef}>
        <CalendarCard
          meals={meals}
          selectedDate={selectedDate}
          viewYear={viewYear}
          viewMonth={viewMonth}
          onChangeMonth={(y, m) => {
            setViewYear(y)
            setViewMonth(m)
          }}
          onSelectDate={setSelectedDate}
          trackingEnabled={trackingEnabled}
          macroGoals={profile?.macroGoals}
        />
      </div>

      <PhotoStripCard meals={meals} onSelectDay={handleSelectDayFromStrip} />

      <SectionTitle>Alle Einträge</SectionTitle>
      <MealSearchSection meals={meals} />
    </div>
  )
}
