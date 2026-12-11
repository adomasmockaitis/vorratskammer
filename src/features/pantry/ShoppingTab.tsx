import { useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, PackagePlus, Plus, Search, ShoppingBag, Trash2, X } from 'lucide-react'
import { PANTRY_CATEGORY_LABELS } from '../../app/constants'
import { db } from '../../db/db'
import { guessCategory as guessShoppingCategory } from '../../lib/categories'
import { normalizeName } from '../../lib/nutrition'
import { euro } from '../../lib/recipeCost'
import type { PantryCategory, ShoppingItem } from '../../types'
import { Button, Card, EmptyState, Segmented, Skeleton, cx, inputClass, toast } from '../../ui/kit'
import { estimateShelfLifeDays, expiresAtFromDays, guessCategory } from './pantryService'

type GroupBy = 'store' | 'category'

const CATEGORY_ORDER = Object.keys(PANTRY_CATEGORY_LABELS) as PantryCategory[]

function summarizeGroupPrices(list: ShoppingItem[]): { sum: number; hasPrice: boolean; hasEstimate: boolean } {
  let sum = 0
  let hasPrice = false
  let hasEstimate = false
  for (const item of list) {
    if (item.price != null && item.price > 0) {
      sum += item.price
      hasPrice = true
      if (item.priceSource !== 'angebot') hasEstimate = true
    }
  }
  return { sum: Math.round(sum * 100) / 100, hasPrice, hasEstimate }
}

export function ShoppingTab() {
  const items = useLiveQuery(() => db.shopping.toArray(), [])
  const [name, setName] = useState('')
  const [query, setQuery] = useState('')
  const [groupBy, setGroupBy] = useState<GroupBy>('store')
  const [moving, setMoving] = useState(false)

  const sorted = useMemo(() => {
    if (!items) return []
    return [...items].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1
      return b.addedAt - a.addedAt
    })
  }, [items])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return sorted
    return sorted.filter((item) => {
      const hay = `${item.name} ${item.store ?? ''} ${item.recipeTitle ?? ''}`.toLowerCase()
      return hay.includes(q)
    })
  }, [sorted, query])

  const openItems = useMemo(() => filtered.filter((i) => !i.done), [filtered])
  const doneFiltered = useMemo(() => filtered.filter((i) => i.done), [filtered])
  const doneItems = useMemo(() => sorted.filter((i) => i.done), [sorted])

  const openGroups = useMemo(() => {
    if (groupBy === 'store') {
      const map = new Map<string, ShoppingItem[]>()
      for (const item of openItems) {
        const key = item.store?.trim() || ''
        const arr = map.get(key) ?? []
        arr.push(item)
        map.set(key, arr)
      }
      return Array.from(map.entries())
        .sort(([a], [b]) => {
          if (!a && b) return 1
          if (a && !b) return -1
          return a.localeCompare(b, 'de')
        })
        .map(([store, groupItems]) => {
          const stats = summarizeGroupPrices(groupItems)
          const base = store || 'Egal wo'
          const title = stats.hasPrice
            ? `${base} – ${!store || stats.hasEstimate ? 'ca. ' : ''}${euro(stats.sum)}`
            : base
          return { key: store || '__none__', title, items: groupItems }
        })
    }

    const map = new Map<PantryCategory, ShoppingItem[]>()
    for (const item of openItems) {
      const cat = item.category ?? guessShoppingCategory(item.name)
      const arr = map.get(cat) ?? []
      arr.push(item)
      map.set(cat, arr)
    }
    return CATEGORY_ORDER.filter((c) => map.has(c)).map((cat) => {
      const groupItems = map.get(cat)!
      const stats = summarizeGroupPrices(groupItems)
      const base = PANTRY_CATEGORY_LABELS[cat]
      const title = stats.hasPrice
        ? `${base} – ${stats.hasEstimate ? 'ca. ' : ''}${euro(stats.sum)}`
        : base
      return { key: cat, title, items: groupItems }
    })
  }, [openItems, groupBy])

  const totals = useMemo(() => {
    let total = 0
    let dealTotal = 0
    for (const item of sorted) {
      if (item.done) continue
      if (item.price != null && item.price > 0) {
        total += item.price
        if (item.priceSource === 'angebot') dealTotal += item.price
      }
    }
    return {
      total: Math.round(total * 100) / 100,
      dealTotal: Math.round(dealTotal * 100) / 100,
    }
  }, [sorted])

  async function handleAdd(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    await db.shopping.add({
      name: trimmed,
      done: false,
      addedAt: Date.now(),
    })
    setName('')
  }

  async function handleToggle(item: ShoppingItem) {
    if (!item.id) return
    await db.shopping.update(item.id, { done: !item.done })
  }

  async function handleDelete(id?: number) {
    if (id == null) return
    await db.shopping.delete(id)
  }

  async function handleClearDone() {
    const ids = doneItems.map((i) => i.id).filter((id): id is number => id != null)
    if (!ids.length) return
    await db.shopping.bulkDelete(ids)
    toast('Erledigte gelöscht', 'info')
  }

  async function handleMoveDoneToPantry() {
    if (!doneItems.length) return
    setMoving(true)
    try {
      const now = Date.now()
      const existingPantry = await db.pantry.toArray()
      const byNorm = new Map(existingPantry.map((p) => [normalizeName(p.name), p]))

      let movedCount = 0
      const deleteIds: number[] = []

      for (const item of doneItems) {
        const trimmed = item.name.trim()
        if (trimmed) {
          const norm = normalizeName(trimmed)
          const days = estimateShelfLifeDays(trimmed)
          const expiresAt = expiresAtFromDays(days, now)
          const existing = norm ? byNorm.get(norm) : undefined

          if (existing?.id != null) {
            await db.pantry.update(existing.id, {
              level: 'viel',
              expiresAt,
              source: 'manuell',
            })
          } else {
            const addedId = await db.pantry.add({
              name: trimmed,
              category: guessCategory(trimmed),
              level: 'viel',
              addedAt: now,
              expiresAt,
              source: 'manuell',
            })
            if (norm) {
              byNorm.set(norm, {
                id: addedId,
                name: trimmed,
                category: guessCategory(trimmed),
                level: 'viel',
                addedAt: now,
                expiresAt,
                source: 'manuell',
              })
            }
          }
          movedCount++
        }
        if (item.id != null) deleteIds.push(item.id)
      }

      if (deleteIds.length) await db.shopping.bulkDelete(deleteIds)
      toast(movedCount === 1 ? '1 Sache in den Vorrat übernommen' : `${movedCount} Sachen in den Vorrat übernommen`)
    } finally {
      setMoving(false)
    }
  }

  function renderItemRow(item: ShoppingItem) {
    const subParts: string[] = []
    if (groupBy === 'category' && item.store?.trim()) subParts.push(item.store.trim())
    if (item.amount) subParts.push(item.amount)
    if (item.recipeTitle) subParts.push(item.recipeTitle)
    const hasPrice = item.price != null && item.price > 0

    return (
      <div key={item.id} className="flex items-center gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => handleToggle(item)}
          aria-label={item.done ? `${item.name} als offen markieren` : `${item.name} abhaken`}
          className={cx(
            'tap grid size-6 shrink-0 place-items-center rounded-lg border transition-colors',
            item.done ? 'border-sage bg-sage text-white' : 'border-line bg-card',
          )}
        >
          {item.done && <Check className="size-4" />}
        </button>

        <button type="button" onClick={() => handleToggle(item)} className="min-w-0 flex-1 text-left">
          <p className={cx('truncate text-[15px] font-medium', item.done ? 'text-ink-3 line-through' : 'text-ink')}>
            {item.name}
          </p>
          {subParts.length > 0 && (
            <p className="truncate text-[12px] text-ink-3">{subParts.join(' · ')}</p>
          )}
        </button>

        {hasPrice && (
          <span
            className={cx(
              'num shrink-0 text-[13px]',
              item.done
                ? 'text-ink-3 line-through'
                : item.priceSource === 'angebot'
                  ? 'font-bold text-sage'
                  : 'font-medium text-ink-2',
            )}
          >
            {item.priceSource === 'angebot' ? euro(item.price!) : `ca. ${euro(item.price!)}`}
          </span>
        )}

        <button
          type="button"
          onClick={() => handleDelete(item.id)}
          aria-label={`${item.name} löschen`}
          className="tap grid size-8 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-card-2 hover:text-ink"
        >
          <X className="size-4" />
        </button>
      </div>
    )
  }

  if (items === undefined) {
    return (
      <div className="mt-4 space-y-3">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-44 w-full" />
      </div>
    )
  }

  return (
    <div className="mt-4 space-y-3">
      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Was brauchst du noch?"
          className={cx(inputClass, 'flex-1')}
        />
        <Button type="submit" variant="sage" className="px-4" disabled={!name.trim()}>
          <Plus className="size-4" />
          Dazu
        </Button>
      </form>

      {sorted.length > 0 && (
        <div className="space-y-2">
          <Segmented
            value={groupBy}
            onChange={setGroupBy}
            options={[
              { value: 'store', label: 'Nach Markt' },
              { value: 'category', label: 'Nach Kategorie' },
            ]}
          />

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Liste durchsuchen …"
              className={cx(inputClass, 'h-10 pl-10 pr-10 text-[14px]')}
            />
            {query && (
              <button
                type="button"
                aria-label="Suche leeren"
                onClick={() => setQuery('')}
                className="tap absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:bg-card-2"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {doneItems.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="sage"
            size="sm"
            loading={moving}
            icon={<PackagePlus className="size-4" />}
            onClick={handleMoveDoneToPantry}
          >
            Erledigte in Vorrat übernehmen
          </Button>
          <Button
            type="button"
            variant="soft"
            size="sm"
            icon={<Trash2 className="size-4" />}
            onClick={handleClearDone}
          >
            Erledigte löschen
          </Button>
        </div>
      )}

      {sorted.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="size-7" />}
          title="Einkaufsliste leer"
          text="Füg oben etwas hinzu oder tipp bei fast leeren Sachen auf „Auf Einkaufsliste“."
        />
      ) : filtered.length === 0 ? (
        <Card className="p-5 text-center">
          <p className="text-[14px] text-ink-2">Nichts passendes auf der Liste.</p>
          <Button type="button" variant="soft" size="sm" onClick={() => setQuery('')} className="mt-3">
            Suche zurücksetzen
          </Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {openGroups.map((group) => (
            <div key={group.key}>
              <p className="num mb-1.5 px-1 text-[12px] font-bold tracking-wide text-ink-2 uppercase">
                {group.title}
              </p>
              <Card className="divide-y divide-line overflow-hidden p-0">
                {group.items.map(renderItemRow)}
              </Card>
            </div>
          ))}

          {doneFiltered.length > 0 && (
            <div>
              <p className="mb-1.5 px-1 text-[12px] font-bold tracking-wide text-ink-3 uppercase">
                Erledigt ({doneFiltered.length})
              </p>
              <Card className="divide-y divide-line overflow-hidden p-0">
                {doneFiltered.map(renderItemRow)}
              </Card>
            </div>
          )}

          {totals.total > 0 && (
            <Card className="flex items-center justify-between gap-3 bg-card-2/60 px-4 py-3 shadow-none">
              <span className="text-[13px] font-semibold text-ink-2">Offene Posten</span>
              <div className="text-right">
                <p className="num text-[15px] font-bold text-ink">
                  Gesamt ca. {euro(totals.total)}
                </p>
                {totals.dealTotal > 0 && (
                  <p className="num text-[12px] font-medium text-sage">
                    davon Angebote {euro(totals.dealTotal)}
                  </p>
                )}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
