import { useState } from 'react'
import { Check, ChevronDown, ChevronUp, Store, X } from 'lucide-react'
import { PANTRY_CATEGORY_LABELS } from '../../app/constants'
import type { PantryItem, Receipt } from '../../types'
import { Button, Card, SectionTitle, toast } from '../../ui/kit'
import { formatPrice, saveScanItems, type ReviewScanItem } from './pantryService'

interface IndexedReviewItem {
  _id: number
  item: ReviewScanItem
}

export function ScanReview({
  items: initialItems,
  store,
  total,
  source,
  receiptSource,
  onSaved,
  onBack,
}: {
  items: ReviewScanItem[]
  store?: string
  total?: number
  source: PantryItem['source']
  receiptSource?: Receipt['source']
  onSaved: (count: number) => void
  onBack: () => void
}) {
  const [rows, setRows] = useState<IndexedReviewItem[]>(() =>
    initialItems.map((item, idx) => ({ _id: idx, item: { ...item } })),
  )
  const [discardedOpen, setDiscardedOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const keptRows = rows.filter((r) => r.item.keep)
  const discardedRows = rows.filter((r) => !r.item.keep)

  function toggleKeep(id: number) {
    setRows((prev) =>
      prev.map((r) => (r._id === id ? { ...r, item: { ...r.item, keep: !r.item.keep } } : r)),
    )
  }

  function updateName(id: number, name: string) {
    setRows((prev) => prev.map((r) => (r._id === id ? { ...r, item: { ...r.item, name } } : r)))
  }

  async function handleSave() {
    if (keptRows.length === 0) return
    setSaving(true)
    try {
      const res = await saveScanItems(
        rows.map((r) => r.item),
        { source, receiptSource, store, total },
      )
      toast(res.savedCount === 1 ? '1 Sache im Vorrat' : `${res.savedCount} Sachen im Vorrat`)
      onSaved(res.savedCount)
    } finally {
      setSaving(false)
    }
  }

  const formattedTotal = formatPrice(total)

  return (
    <div className="space-y-4">
      {(store || formattedTotal) && (
        <Card className="flex items-center justify-between gap-3 bg-card-2 p-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Store className="size-4 shrink-0 text-ink-3" />
            <span className="truncate text-[14px] font-semibold text-ink">{store || 'Einkauf'}</span>
          </div>
          {formattedTotal && <span className="num shrink-0 text-[15px] font-bold text-ink">{formattedTotal}</span>}
        </Card>
      )}

      <p className="text-[13px] text-ink-3">Tippe auf eine Zeile, um sie zu verschieben. Namen kannst du direkt ändern.</p>

      <section>
        <SectionTitle action={<span className="num text-[13px] font-semibold text-sage">{keptRows.length}</span>}>
          Kommt in den Vorrat
        </SectionTitle>
        {keptRows.length === 0 ? (
          <Card className="p-4 text-center text-[13px] text-ink-3">
            Alles aussortiert – tippe unten auf eine Position, um sie wieder aufzunehmen.
          </Card>
        ) : (
          <Card className="divide-y divide-line overflow-hidden p-0">
            {keptRows.map(({ _id, item }) => {
              const priceLabel = formatPrice(item.price)
              const catLabel = item.category ? PANTRY_CATEGORY_LABELS[item.category] : undefined
              return (
                <div
                  key={_id}
                  onClick={() => toggleKeep(_id)}
                  className="tap flex cursor-pointer items-center gap-3 px-4 py-3"
                >
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-sage text-white">
                    <Check className="size-3.5" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <input
                      type="text"
                      value={item.name}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => updateName(_id, e.target.value)}
                      aria-label="Artikelname"
                      className="w-full bg-transparent text-[15px] font-semibold text-ink outline-none focus:underline"
                    />
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-ink-3">
                      {catLabel && <span>{catLabel}</span>}
                      {item.amount != null && (
                        <span className="num">
                          · {item.amount}
                          {item.unit ? ` ${item.unit}` : ''}
                        </span>
                      )}
                      {item.nutrition && <span className="num">· {Math.round(item.nutrition.kcal)} kcal/100g</span>}
                    </div>
                  </div>

                  {priceLabel && <span className="num shrink-0 text-[14px] font-semibold text-ink-2">{priceLabel}</span>}
                </div>
              )
            })}
          </Card>
        )}
      </section>

      {discardedRows.length > 0 && (
        <section>
          <button
            type="button"
            onClick={() => setDiscardedOpen((o) => !o)}
            className="tap mt-2 flex w-full items-center justify-between rounded-2xl bg-card-2 px-4 py-3 text-left"
          >
            <span className="text-[14px] font-bold text-ink-2">
              Aussortiert <span className="num ml-1 text-ink-3">({discardedRows.length})</span>
            </span>
            {discardedOpen ? <ChevronUp className="size-4 text-ink-3" /> : <ChevronDown className="size-4 text-ink-3" />}
          </button>

          {discardedOpen && (
            <Card className="mt-2 divide-y divide-line overflow-hidden p-0">
              {discardedRows.map(({ _id, item }) => {
                const priceLabel = formatPrice(item.price)
                return (
                  <button
                    key={_id}
                    type="button"
                    onClick={() => toggleKeep(_id)}
                    className="tap flex w-full items-center gap-3 px-4 py-3 text-left"
                  >
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-card-2 text-ink-3">
                      <X className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium text-ink-2">{item.name}</p>
                      <p className="truncate text-[12px] text-ink-3">{item.reason || 'Aussortiert'}</p>
                    </div>
                    {priceLabel && <span className="num shrink-0 text-[13px] text-ink-3">{priceLabel}</span>}
                  </button>
                )
              })}
            </Card>
          )}
        </section>
      )}

      <div className="flex gap-2 pt-2">
        <Button type="button" variant="soft" onClick={onBack} disabled={saving}>
          Zurück
        </Button>
        <Button
          type="button"
          variant="primary"
          className="flex-1"
          loading={saving}
          disabled={keptRows.length === 0}
          onClick={handleSave}
        >
          Speichern (<span className="num">{keptRows.length}</span>)
        </Button>
      </div>
    </div>
  )
}
