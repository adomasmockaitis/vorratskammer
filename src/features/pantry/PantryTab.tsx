import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Clock, PackageOpen, Plus, ScanLine, Search, ShoppingCart, X } from 'lucide-react'
import { LEVEL_LABELS, PANTRY_CATEGORY_LABELS } from '../../app/constants'
import { db } from '../../db/db'
import { daysUntil, relativeDays } from '../../lib/dates'
import type { PantryCategory, PantryItem, StockLevel } from '../../types'
import { Button, Card, Chip, EmptyState, SectionTitle, Skeleton, cx, inputClass, toast } from '../../ui/kit'
import { EditPantrySheet, QuickAddSheet } from './PantryItemSheets'
import { SOURCE_LABELS, addToShoppingList, formatPrice } from './pantryService'

const LEVELS: StockLevel[] = ['viel', 'wenig', 'fast_leer']

const LEVEL_DOT_STYLE: Record<StockLevel, string> = {
  viel: 'bg-sage',
  wenig: 'bg-amber',
  fast_leer: 'bg-berry',
}

export function PantryTab({ onOpenScanner }: { onOpenScanner: () => void }) {
  const items = useLiveQuery(() => db.pantry.toArray(), [])
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<PantryCategory | 'alle'>('alle')
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<PantryItem | null>(null)

  const expiringSoon = useMemo(() => {
    if (!items) return []
    return items
      .filter((item) => item.expiresAt != null && daysUntil(item.expiresAt) <= 3)
      .sort((a, b) => (a.expiresAt ?? 0) - (b.expiresAt ?? 0))
  }, [items])

  const countsByCategory = useMemo(() => {
    const map = new Map<PantryCategory, number>()
    if (!items) return map
    for (const item of items) {
      map.set(item.category, (map.get(item.category) ?? 0) + 1)
    }
    return map
  }, [items])

  const grouped = useMemo(() => {
    if (!items) return []
    const q = query.trim().toLowerCase()
    const filtered = items.filter((item) => {
      if (categoryFilter !== 'alle' && item.category !== categoryFilter) return false
      if (q && !item.name.toLowerCase().includes(q)) return false
      return true
    })

    const byCat = new Map<PantryCategory, PantryItem[]>()
    for (const item of filtered) {
      const list = byCat.get(item.category) ?? []
      list.push(item)
      byCat.set(item.category, list)
    }

    const categories = Object.keys(PANTRY_CATEGORY_LABELS) as PantryCategory[]
    return categories
      .map((cat) => ({
        category: cat,
        label: PANTRY_CATEGORY_LABELS[cat],
        items: (byCat.get(cat) ?? []).sort((a, b) => a.name.localeCompare(b.name, 'de')),
      }))
      .filter((g) => g.items.length > 0)
  }, [items, query, categoryFilter])

  async function handleSetLevel(item: PantryItem, level: StockLevel) {
    if (!item.id || item.level === level) return
    await db.pantry.update(item.id, { level })
  }

  async function handleAddShopping(item: PantryItem) {
    const res = await addToShoppingList(item.name)
    toast(res === 'added' ? 'Auf der Einkaufsliste' : 'Steht schon auf der Einkaufsliste', res === 'added' ? 'ok' : 'info')
  }

  if (items === undefined) {
    return (
      <div className="mt-4 space-y-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  return (
    <div className="mt-4">
      {items.length === 0 ? (
        <EmptyState
          icon={<PackageOpen className="size-7" />}
          title="Noch leer hier"
          text="Scanne deinen Kühlschrank, einen Kassenbon oder leg direkt manuell los."
          action={
            <Button variant="primary" icon={<ScanLine className="size-4" />} onClick={onOpenScanner}>
              Jetzt scannen
            </Button>
          }
        />
      ) : (
        <>
          {expiringSoon.length > 0 && (
            <Card className="mb-4 border-amber/25 bg-amber-soft p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="size-4 text-amber" />
                  <h2 className="text-[15px] font-bold text-ink">Ablauf-Radar</h2>
                </div>
                <span className="num rounded-full bg-card/80 px-2.5 py-0.5 text-[12px] font-bold text-amber">
                  {expiringSoon.length}
                </span>
              </div>
              <div className="divide-y divide-amber/15">
                {expiringSoon.map((item) => {
                  const days = daysUntil(item.expiresAt!)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setEditingItem(item)}
                      className="tap flex w-full items-center justify-between py-2 text-left first:pt-0 last:pb-0"
                    >
                      <span className="truncate pr-3 text-[14px] font-semibold text-ink">{item.name}</span>
                      <span className={cx('num shrink-0 text-[13px] font-semibold', days < 0 ? 'text-berry' : 'text-amber')}>
                        {relativeDays(item.expiresAt!)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </Card>
          )}

          <div className="relative mb-3">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Vorrat durchsuchen …"
              className={cx(inputClass, 'pr-10 pl-10')}
            />
            {query && (
              <button
                type="button"
                aria-label="Suche löschen"
                onClick={() => setQuery('')}
                className="tap absolute top-1/2 right-3 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-card-2 text-ink-3"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            <Chip tone="sage" active={categoryFilter === 'alle'} onClick={() => setCategoryFilter('alle')}>
              Alle <span className="num opacity-75">{items.length}</span>
            </Chip>
            {(Object.entries(PANTRY_CATEGORY_LABELS) as [PantryCategory, string][]).map(([cat, label]) => {
              const count = countsByCategory.get(cat) ?? 0
              return (
                <Chip
                  key={cat}
                  tone="sage"
                  active={categoryFilter === cat}
                  onClick={() => setCategoryFilter(categoryFilter === cat ? 'alle' : cat)}
                >
                  {label}
                  {count > 0 && <span className="num opacity-75">{count}</span>}
                </Chip>
              )
            })}
          </div>

          {grouped.length === 0 ? (
            <EmptyState
              icon={<Search className="size-6" />}
              title="Nichts gefunden"
              text="Für deine Suche gibt es gerade keinen Treffer im Vorrat."
            />
          ) : (
            grouped.map((group) => (
              <section key={group.category}>
                <SectionTitle
                  action={<span className="num text-[13px] font-semibold text-ink-3">{group.items.length}</span>}
                >
                  {group.label}
                </SectionTitle>
                <Card className="divide-y divide-line overflow-hidden p-0">
                  {group.items.map((item) => {
                    const priceLabel = formatPrice(item.price)
                    const expDays = item.expiresAt != null ? daysUntil(item.expiresAt) : null
                    return (
                      <div key={item.id} className="px-4 py-3">
                        <div
                          onClick={() => setEditingItem(item)}
                          className="tap flex cursor-pointer items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[15px] font-semibold text-ink">{item.name}</p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-ink-3">
                              <span>{SOURCE_LABELS[item.source]}</span>
                              {item.amount != null && (
                                <span className="num">
                                  · {item.amount}
                                  {item.unit ? ` ${item.unit}` : ''}
                                </span>
                              )}
                              {priceLabel && <span className="num">· {priceLabel}</span>}
                              {item.expiresAt != null && expDays != null && (
                                <span
                                  className={cx(
                                    'num',
                                    expDays < 0 ? 'font-semibold text-berry' : expDays <= 3 ? 'font-semibold text-amber' : '',
                                  )}
                                >
                                  · {relativeDays(item.expiresAt)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div
                            className="flex shrink-0 items-center gap-1 rounded-full bg-card-2 p-1"
                            onClick={(e) => e.stopPropagation()}
                            role="group"
                            aria-label={`Bestand für ${item.name}`}
                          >
                            {LEVELS.map((lvl) => {
                              const active = item.level === lvl
                              return (
                                <button
                                  key={lvl}
                                  type="button"
                                  title={LEVEL_LABELS[lvl]}
                                  aria-label={`${item.name}: ${LEVEL_LABELS[lvl]}`}
                                  aria-pressed={active}
                                  onClick={() => handleSetLevel(item, lvl)}
                                  className={cx(
                                    'tap grid size-6 place-items-center rounded-full transition-colors',
                                    active ? 'bg-card shadow-card' : 'opacity-45 hover:opacity-80',
                                  )}
                                >
                                  <span
                                    className={cx(
                                      'rounded-full transition-transform',
                                      LEVEL_DOT_STYLE[lvl],
                                      active ? 'size-3' : 'size-2',
                                    )}
                                  />
                                </button>
                              )
                            })}
                          </div>
                        </div>

                        {item.level === 'fast_leer' && (
                          <div className="mt-2">
                            <button
                              type="button"
                              onClick={() => handleAddShopping(item)}
                              className="tap inline-flex items-center gap-1.5 rounded-full bg-sage-soft px-3 py-1 text-[12px] font-semibold text-sage"
                            >
                              <ShoppingCart className="size-3.5" />
                              Auf Einkaufsliste
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </Card>
              </section>
            ))
          )}
        </>
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-30 mx-auto flex max-w-xl justify-end px-4">
        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          aria-label="Zutat schnell hinzufügen"
          className="tap pointer-events-auto grid size-14 place-items-center rounded-full bg-sage text-white shadow-float"
        >
          <Plus className="size-6" />
        </button>
      </div>

      <QuickAddSheet open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
      <EditPantrySheet item={editingItem} onClose={() => setEditingItem(null)} />
    </div>
  )
}
