import { useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, ShoppingCart, Sparkles } from 'lucide-react'
import { SHELF_DEFAULTS, SHELF_GROUP_LABELS } from '../../app/constants'
import { db } from '../../db/db'
import type { ShelfItem, ShelfStatus } from '../../types'
import { Button, Card, EmptyState, SectionTitle, Skeleton, cx, inputClass, toast } from '../../ui/kit'
import { addToShoppingList } from './pantryService'

const GROUP_ORDER: ShelfItem['group'][] = ['basis', 'oel_essig', 'gewuerz', 'sauce']

const NEXT_STATUS: Record<ShelfStatus, ShelfStatus> = {
  ok: 'fast_leer',
  fast_leer: 'leer',
  leer: 'ok',
}

const STATUS_STYLE: Record<ShelfStatus, { pill: string; dot: string; label: string }> = {
  ok: { pill: 'bg-sage-soft text-sage', dot: 'bg-sage', label: 'Da' },
  fast_leer: { pill: 'bg-amber-soft text-amber', dot: 'bg-amber', label: 'Fast leer' },
  leer: { pill: 'bg-berry/10 text-berry', dot: 'bg-berry', label: 'Leer' },
}

export function ShelfTab() {
  const items = useLiveQuery(() => db.shelf.toArray(), [])
  const [name, setName] = useState('')
  const [group, setGroup] = useState<ShelfItem['group']>('gewuerz')
  const [adding, setAdding] = useState(false)

  const grouped = useMemo(() => {
    if (!items) return []
    const byGroup = new Map<ShelfItem['group'], ShelfItem[]>()
    for (const item of items) {
      const list = byGroup.get(item.group) ?? []
      list.push(item)
      byGroup.set(item.group, list)
    }
    return GROUP_ORDER.map((g) => ({
      group: g,
      label: SHELF_GROUP_LABELS[g],
      items: (byGroup.get(g) ?? []).sort((a, b) => a.name.localeCompare(b.name, 'de')),
    })).filter((g) => g.items.length > 0)
  }, [items])

  async function handleAdd(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    setAdding(true)
    try {
      const existing = await db.shelf.toArray()
      const hit = existing.find((s) => s.name.trim().toLowerCase() === trimmed.toLowerCase())
      if (hit?.id != null) {
        await db.shelf.update(hit.id, { status: 'ok', group })
        toast('Schon im Regal – wieder auf Da gesetzt', 'info')
      } else {
        await db.shelf.add({ name: trimmed, group, status: 'ok' })
        toast('Im Gewürzregal gespeichert')
      }
      setName('')
    } finally {
      setAdding(false)
    }
  }

  async function handleSeedDefaults() {
    const existing = await db.shelf.toArray()
    const existingLower = new Set(existing.map((s) => s.name.trim().toLowerCase()))
    const missing = SHELF_DEFAULTS.filter((d) => !existingLower.has(d.name.toLowerCase())).map((d) => ({
      name: d.name,
      group: d.group,
      status: 'ok' as const,
    }))
    if (missing.length > 0) {
      await db.shelf.bulkAdd(missing)
      toast(`${missing.length} Basics angelegt`)
    }
  }

  async function handleToggle(item: ShelfItem) {
    if (!item.id) return
    await db.shelf.update(item.id, { status: NEXT_STATUS[item.status] })
  }

  async function handleShopping(item: ShelfItem) {
    const res = await addToShoppingList(item.name)
    toast(res === 'added' ? 'Auf der Einkaufsliste' : 'Steht schon auf der Einkaufsliste', res === 'added' ? 'ok' : 'info')
  }

  if (items === undefined) {
    return (
      <div className="mt-4 space-y-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-36 w-full" />
      </div>
    )
  }

  return (
    <div className="mt-4">
      <p className="mb-3 text-[13px] text-ink-3">Wird beim Kochen nie ausgebucht.</p>

      <Card className="p-3.5">
        <form onSubmit={handleAdd} className="space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Gewürz, Öl oder Sauce …"
              className={cx(inputClass, 'h-11 flex-1')}
            />
            <Button type="submit" variant="sage" size="md" className="h-11 px-4" loading={adding} disabled={!name.trim()}>
              <Plus className="size-4" />
              Dazu
            </Button>
          </div>
          <select
            value={group}
            onChange={(e) => setGroup(e.target.value as ShelfItem['group'])}
            className={cx(inputClass, 'h-10 text-[14px]')}
          >
            {GROUP_ORDER.map((g) => (
              <option key={g} value={g}>
                {SHELF_GROUP_LABELS[g]}
              </option>
            ))}
          </select>
        </form>
      </Card>

      {items.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="size-7" />}
          title="Gewürzregal noch leer"
          text="Leg deine Basics an, damit Rezepte sie als vorhanden zählen."
          action={
            <Button variant="sage" onClick={handleSeedDefaults}>
              Standard-Regal anlegen
            </Button>
          }
        />
      ) : (
        grouped.map((g) => (
          <section key={g.group}>
            <SectionTitle action={<span className="num text-[13px] font-semibold text-ink-3">{g.items.length}</span>}>
              {g.label}
            </SectionTitle>
            <div className="flex flex-wrap gap-2">
              {g.items.map((item) => {
                const st = STATUS_STYLE[item.status]
                const low = item.status === 'fast_leer' || item.status === 'leer'
                return (
                  <div
                    key={item.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card py-1 pr-1.5 pl-3 shadow-card"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggle(item)}
                      className="tap flex items-center gap-2 text-left"
                      title="Tippen zum Wechseln"
                    >
                      <span className="text-[14px] font-medium text-ink">{item.name}</span>
                      <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', st.pill)}>
                        <span className={cx('size-1.5 rounded-full', st.dot)} />
                        {st.label}
                      </span>
                    </button>
                    {low && (
                      <button
                        type="button"
                        onClick={() => handleShopping(item)}
                        className="tap inline-flex items-center gap-1 rounded-full bg-sage-soft px-2 py-0.5 text-[11px] font-semibold text-sage"
                        title="Auf Einkaufsliste"
                      >
                        <ShoppingCart className="size-3" />
                        Auf Einkaufsliste
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        ))
      )}
    </div>
  )
}
