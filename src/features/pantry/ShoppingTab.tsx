import { useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, PackagePlus, Plus, ShoppingBag, Trash2, X } from 'lucide-react'
import { db } from '../../db/db'
import { normalizeName } from '../../lib/nutrition'
import type { ShoppingItem } from '../../types'
import { Button, Card, EmptyState, Skeleton, cx, inputClass, toast } from '../../ui/kit'
import { estimateShelfLifeDays, expiresAtFromDays, guessCategory } from './pantryService'

export function ShoppingTab() {
  const items = useLiveQuery(() => db.shopping.toArray(), [])
  const [name, setName] = useState('')
  const [moving, setMoving] = useState(false)

  const sorted = useMemo(() => {
    if (!items) return []
    return [...items].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1
      return b.addedAt - a.addedAt
    })
  }, [items])

  const doneItems = useMemo(() => sorted.filter((i) => i.done), [sorted])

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

  if (items === undefined) {
    return (
      <div className="mt-4 space-y-3">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-44 w-full" />
      </div>
    )
  }

  return (
    <div className="mt-4">
      <form onSubmit={handleAdd} className="mb-3 flex gap-2">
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

      {doneItems.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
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
      ) : (
        <Card className="divide-y divide-line overflow-hidden p-0">
          {sorted.map((item) => (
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
                {(item.amount || item.recipeTitle) && (
                  <p className="truncate text-[12px] text-ink-3">
                    {[item.amount, item.recipeTitle].filter(Boolean).join(' · ')}
                  </p>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleDelete(item.id)}
                aria-label={`${item.name} löschen`}
                className="tap grid size-8 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-card-2 hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
