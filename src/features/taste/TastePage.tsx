import { useLiveQuery } from 'dexie-react-hooks'
import { Sparkles, CalendarDays, Radar, Orbit } from 'lucide-react'
import { db } from '../../db/db'
import { Card, EmptyState, Page, PageHeader, SectionTitle } from '../../ui/kit'
import { SLOT_LABELS } from '../../lib/dates'

/**
 * Phase 1: einfacher, unbegrenzter Verlauf.
 * Phase 2 ergänzt Geschmacks-Radar, 2D-Galaxie (PCA), Bubbles, Kalender & Trend-Charts.
 */
export default function TastePage() {
  const meals = useLiveQuery(() => db.meals.orderBy('loggedAt').reverse().limit(60).toArray(), [])
  const cookedCount = useLiveQuery(() => db.interactions.where('type').equals('gekocht').count(), [])

  const byDate = new Map<string, NonNullable<typeof meals>>()
  for (const m of meals ?? []) byDate.set(m.date, [...(byDate.get(m.date) ?? []), m])

  return (
    <Page>
      <PageHeader eyebrow="Was dir schmeckt" title="Geschmack & Verlauf" />

      <div className="grid grid-cols-3 gap-3">
        {[
          { icon: Radar, label: 'Geschmacks-Radar' },
          { icon: Orbit, label: 'Geschmacks-Galaxie' },
          { icon: CalendarDays, label: 'Trends' },
        ].map(({ icon: Icon, label }) => (
          <Card key={label} className="flex flex-col items-center gap-2 p-4 text-center opacity-70">
            <Icon className="size-6 text-ink-3" />
            <span className="text-[12px] font-semibold text-ink-2">{label}</span>
          </Card>
        ))}
      </div>
      <p className="mt-3 text-[13px] text-ink-3">
        Dein Geschmacksprofil lernt mit jedem gekochten Gericht mit. Die Auswertungen kommen im nächsten Update –
        bisher {cookedCount ?? 0} gekochte Gerichte gesammelt.
      </p>

      <SectionTitle>Verlauf</SectionTitle>
      {meals && meals.length === 0 && (
        <EmptyState icon={<Sparkles className="size-7" />} title="Noch nichts gegessen" text="Alles, was du einträgst, landet hier – für immer, nur auf deinem Gerät." />
      )}
      <div className="space-y-4">
        {[...byDate.entries()].map(([date, list]) => (
          <div key={date}>
            <p className="mb-2 text-[13px] font-semibold text-ink-3">
              {new Date(date + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}
              <span className="num ml-2">· {Math.round(list.reduce((s, m) => s + m.macros.kcal, 0))} kcal</span>
            </p>
            <Card className="divide-y divide-line p-0">
              {list.map((m) => (
                <div key={m.id} className="flex items-center justify-between px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold">{m.title}</p>
                    <p className="text-[12px] text-ink-3">{SLOT_LABELS[m.slot]}{m.guest ? ' · Gäste' : ''}</p>
                  </div>
                  <span className="num shrink-0 text-[14px] font-bold">{Math.round(m.macros.kcal)}</span>
                </div>
              ))}
            </Card>
          </div>
        ))}
      </div>
    </Page>
  )
}
