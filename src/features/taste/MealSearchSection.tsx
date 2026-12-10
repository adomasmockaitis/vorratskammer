import { useEffect, useMemo, useState } from 'react'
import { Search, Sparkles, X } from 'lucide-react'
import { SLOT_LABELS } from '../../lib/dates'
import type { ISODate, MealLog } from '../../types'
import { Button, Card, EmptyState, inputClass } from '../../ui/kit'
import { formatIntDE, formatLongDate } from './dateUtils'
import { PhotoThumb } from './photoHelpers'

const PAGE_SIZE = 50

export function MealSearchSection({ meals }: { meals: MealLog[] }) {
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)

  useEffect(() => {
    setLimit(PAGE_SIZE)
  }, [query])

  const trimmed = query.trim().toLowerCase()

  const filtered = useMemo(() => {
    if (!trimmed) return meals
    return meals.filter((m) => m.title.toLowerCase().includes(trimmed))
  }, [meals, trimmed])

  const visible = filtered.slice(0, limit)

  const grouped = useMemo(() => {
    const byDate = new Map<ISODate, MealLog[]>()
    for (const m of visible) {
      const list = byDate.get(m.date)
      if (list) list.push(m)
      else byDate.set(m.date, [m])
    }
    return [...byDate.entries()]
  }, [visible])

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-3" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Mahlzeiten durchsuchen…"
          aria-label="Mahlzeiten durchsuchen"
          className={`${inputClass} pr-10 pl-11`}
        />
        {query && (
          <button
            type="button"
            aria-label="Suche leeren"
            onClick={() => setQuery('')}
            className="tap absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:bg-card-2"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {meals.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="size-7" />}
          title="Noch nichts gegessen"
          text="Alles, was du einträgst, landet hier – für immer, nur auf deinem Gerät."
        />
      ) : filtered.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-[14px] font-semibold text-ink">Nichts gefunden für „{query.trim()}“</p>
          <p className="mt-1 text-[12px] text-ink-3">Probier einen kürzeren Suchbegriff.</p>
        </Card>
      ) : (
        <>
          <div className="space-y-4">
            {grouped.map(([date, list]) => (
              <div key={date}>
                <p className="mb-2 text-[13px] font-semibold text-ink-3">
                  {formatLongDate(date)}
                  <span className="num ml-2">
                    · {formatIntDE(list.reduce((s, m) => s + m.macros.kcal, 0))} kcal
                  </span>
                </p>
                <Card className="divide-y divide-line p-0">
                  {list.map((m) => (
                    <div
                      key={m.id ?? `${m.loggedAt}-${m.title}`}
                      className="flex items-center gap-3 px-4 py-3"
                    >
                      {m.photoId != null && (
                        <PhotoThumb photoId={m.photoId} alt={m.title} className="size-10 shrink-0 rounded-xl" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-semibold">{m.title}</p>
                        <p className="text-[12px] text-ink-3">
                          {SLOT_LABELS[m.slot]}
                          {m.guest ? ' · Gäste' : ''}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="num block text-[14px] font-bold">{Math.round(m.macros.kcal)}</span>
                        <span className="num block text-[11px] text-ink-3">{Math.round(m.macros.protein)} g P</span>
                      </div>
                    </div>
                  ))}
                </Card>
              </div>
            ))}
          </div>

          {filtered.length > visible.length && (
            <div className="pt-1 text-center">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setLimit((cur) => cur + PAGE_SIZE)}
              >
                Mehr laden ({filtered.length - visible.length} weitere)
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
