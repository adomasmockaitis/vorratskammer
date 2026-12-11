import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Info, Pencil, Plus, Search, Sparkles, Tag, Trash2, Upload, X } from 'lucide-react'
import { PANTRY_CATEGORY_LABELS } from '../../app/constants'
import { db } from '../../db/db'
import { guessCategory } from '../../lib/categories'
import { normalizeName } from '../../lib/nutrition'
import type { Deal, PantryCategory } from '../../types'
import {
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  IconButton,
  SectionTitle,
  Segmented,
  Sheet,
  Skeleton,
  cx,
  inputClass,
  toast,
} from '../../ui/kit'
import { DealImportSheet } from './DealImportSheet'
import { DealRecipesCard } from './DealRecipesCard'
import { SpontanCheckCard } from './SpontanCheckCard'
import { useDealImportJob } from './dealImportJob'
import {
  buildDealShoppingAmount,
  deleteExpiredDeals,
  formatEuro,
  formatScore,
  formatValidDate,
  getDealDisplayMeta,
  repairFreshExpiredDeals,
  updateDeal,
} from './dealService'

type SortKey = 'score' | 'discount' | 'basePrice' | 'price'
type GroupMode = 'none' | 'store' | 'category'

const SORT_OPTIONS: { id: SortKey; label: string }[] = [
  { id: 'score', label: 'Deal-Score' },
  { id: 'discount', label: 'Rabatt %' },
  { id: 'basePrice', label: 'Grundpreis' },
  { id: 'price', label: 'Preis' },
]

const UNIT_OPTIONS = ['g', 'kg', 'ml', 'l', 'stk'] as const
const CATEGORY_ORDER = Object.keys(PANTRY_CATEGORY_LABELS) as PantryCategory[]

function scoreBadgeStyle(score: number): { box: string; sublabel: string } {
  if (score >= 8) {
    return { box: 'bg-terra text-white', sublabel: 'Top' }
  }
  if (score >= 5) {
    return { box: 'bg-sage-soft text-sage', sublabel: '/10' }
  }
  return { box: 'bg-card-2 text-ink-3', sublabel: '/10' }
}

function dealCategory(deal: Deal): PantryCategory {
  return deal.category ?? guessCategory(deal.name)
}

function dealDiscountPct(deal: Deal): number {
  if (deal.refNormal != null && deal.refNormal > 0 && deal.pricePerBase != null) {
    return Math.round((1 - deal.pricePerBase / deal.refNormal) * 100)
  }
  return -1
}

export function DealsTab() {
  const [importOpen, setImportOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [storeFilter, setStoreFilter] = useState<string>('alle')
  const [categoryFilter, setCategoryFilter] = useState<PantryCategory | 'alle'>('alle')
  const [sortBy, setSortBy] = useState<SortKey>('score')
  const [groupBy, setGroupBy] = useState<GroupMode>('none')
  const [cleaning, setCleaning] = useState(false)
  const [dishesByDealId, setDishesByDealId] = useState<Record<number, string[]>>({})

  const [editingDeal, setEditingDeal] = useState<Deal | null>(null)
  const [editName, setEditName] = useState('')
  const [editPrice, setEditPrice] = useState('')
  const [editAmount, setEditAmount] = useState('')
  const [editUnit, setEditUnit] = useState('')
  const [editStore, setEditStore] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  const importJob = useDealImportJob()
  const finishedAt = importJob.status === 'done' ? importJob.finishedAt : 0

  useEffect(() => {
    if (importJob.status !== 'done') return
    const next = importJob.result.dishesByDealId
    if (Object.keys(next).length > 0) {
      setDishesByDealId((prev) => ({ ...prev, ...next }))
    }
  }, [importJob.status, finishedAt])

  const dealData = useLiveQuery(async () => {
    const now = Date.now()
    const all = await db.deals.toArray()
    const active = all
      .filter((d) => d.validUntil == null || d.validUntil >= now)
      .sort((a, b) => (b.dealScore ?? 0) - (a.dealScore ?? 0) || b.addedAt - a.addedAt)
    const expiredCount = all.filter((d) => d.validUntil != null && d.validUntil < now).length
    return { active, expiredCount }
  }, [])

  // Einmalig: Angebote reparieren, die wegen falsch geratenem Jahr sofort abgelaufen waren
  useEffect(() => {
    void repairFreshExpiredDeals().catch(() => {})
  }, [])

  const active = dealData?.active ?? []
  const expiredCount = dealData?.expiredCount ?? 0

  const stores = useMemo(() => {
    const seen = new Set<string>()
    const list: string[] = []
    for (const d of active) {
      const store = d.store?.trim()
      if (!store) continue
      const key = store.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      list.push(store)
    }
    return list.sort((a, b) => a.localeCompare(b, 'de'))
  }, [active])

  const categories = useMemo(() => {
    const present = new Set<PantryCategory>()
    for (const d of active) present.add(dealCategory(d))
    return CATEGORY_ORDER.filter((c) => present.has(c))
  }, [active])

  const effectiveStoreFilter = useMemo(() => {
    if (storeFilter === 'alle') return 'alle'
    return stores.some((s) => s.toLowerCase() === storeFilter.toLowerCase()) ? storeFilter : 'alle'
  }, [storeFilter, stores])

  const effectiveCategoryFilter = useMemo(() => {
    if (categoryFilter === 'alle') return 'alle'
    return categories.includes(categoryFilter) ? categoryFilter : 'alle'
  }, [categoryFilter, categories])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = active.filter((d) => {
      if (effectiveStoreFilter !== 'alle' && d.store?.trim().toLowerCase() !== effectiveStoreFilter.toLowerCase()) {
        return false
      }
      if (effectiveCategoryFilter !== 'alle' && dealCategory(d) !== effectiveCategoryFilter) {
        return false
      }
      if (q) {
        const hay = `${d.name} ${d.brand ?? ''} ${d.product ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    const sorted = [...list]
    sorted.sort((a, b) => {
      if (sortBy === 'discount') {
        return dealDiscountPct(b) - dealDiscountPct(a) || (b.dealScore ?? 0) - (a.dealScore ?? 0)
      }
      if (sortBy === 'basePrice') {
        const pa = a.pricePerBase ?? Number.POSITIVE_INFINITY
        const pb = b.pricePerBase ?? Number.POSITIVE_INFINITY
        return pa - pb || a.price - b.price
      }
      if (sortBy === 'price') {
        return a.price - b.price || (b.dealScore ?? 0) - (a.dealScore ?? 0)
      }
      return (b.dealScore ?? 0) - (a.dealScore ?? 0) || b.addedAt - a.addedAt
    })
    return sorted
  }, [active, query, effectiveStoreFilter, effectiveCategoryFilter, sortBy])

  const grouped = useMemo(() => {
    if (groupBy === 'none') return [{ key: 'all', title: '', items: filtered }]
    if (groupBy === 'store') {
      const map = new Map<string, Deal[]>()
      for (const d of filtered) {
        const key = d.store?.trim() || 'Ohne Markt'
        const arr = map.get(key) ?? []
        arr.push(d)
        map.set(key, arr)
      }
      return Array.from(map.entries())
        .sort(([a], [b]) => {
          if (a === 'Ohne Markt') return 1
          if (b === 'Ohne Markt') return -1
          return a.localeCompare(b, 'de')
        })
        .map(([title, items]) => ({ key: title, title, items }))
    }
    const map = new Map<PantryCategory, Deal[]>()
    for (const d of filtered) {
      const cat = dealCategory(d)
      const arr = map.get(cat) ?? []
      arr.push(d)
      map.set(cat, arr)
    }
    return CATEGORY_ORDER.filter((c) => map.has(c)).map((c) => ({
      key: c,
      title: PANTRY_CATEGORY_LABELS[c],
      items: map.get(c)!,
    }))
  }, [filtered, groupBy])

  const hasActiveFilters =
    query.trim().length > 0 || effectiveStoreFilter !== 'alle' || effectiveCategoryFilter !== 'alle'

  const latestValidUntil = useMemo(() => {
    let maxTs = 0
    for (const d of active) {
      if (d.validUntil != null && d.validUntil > maxTs) {
        maxTs = d.validUntil
      }
    }
    return maxTs > 0 ? maxTs : null
  }, [active])

  function resetFilters() {
    setQuery('')
    setStoreFilter('alle')
    setCategoryFilter('alle')
  }

  function openEditDeal(deal: Deal) {
    setEditingDeal(deal)
    setEditName(deal.name)
    setEditPrice(String(deal.price).replace('.', ','))
    setEditAmount(deal.amount != null ? String(deal.amount).replace('.', ',') : '')
    setEditUnit(deal.unit ?? '')
    setEditStore(deal.store ?? '')
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault()
    if (!editingDeal?.id || savingEdit) return
    const parsedPrice = Number(editPrice.replace(',', '.'))
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      toast('Bitte einen gültigen Preis eingeben.', 'info')
      return
    }
    const parsedAmount = editAmount.trim() ? Number(editAmount.replace(',', '.')) : undefined
    if (parsedAmount !== undefined && (!Number.isFinite(parsedAmount) || parsedAmount <= 0)) {
      toast('Bitte eine gültige Menge eingeben.', 'info')
      return
    }

    setSavingEdit(true)
    try {
      await updateDeal(editingDeal.id, {
        name: editName.trim() || editingDeal.name,
        price: parsedPrice,
        amount: parsedAmount,
        unit: editUnit.trim() || undefined,
        store: editStore.trim() || undefined,
      })
      toast('Gespeichert')
      setEditingDeal(null)
    } finally {
      setSavingEdit(false)
    }
  }

  async function handleDeleteExpired() {
    setCleaning(true)
    try {
      const deleted = await deleteExpiredDeals()
      if (deleted === 0) {
        toast('Keine abgelaufenen Angebote da', 'info')
      } else if (deleted === 1) {
        toast('1 abgelaufenes Angebot gelöscht', 'info')
      } else {
        toast(`${deleted} abgelaufene Angebote gelöscht`, 'info')
      }
    } finally {
      setCleaning(false)
    }
  }

  async function handleAddDealToShopping(deal: Deal) {
    const trimmed = deal.name.trim()
    if (!trimmed) return
    const norm = normalizeName(trimmed)
    const existing = await db.shopping.toArray()
    const alreadyOpen = existing.some((s) => !s.done && normalizeName(s.name) === norm)
    if (alreadyOpen) {
      toast('Schon auf der Einkaufsliste', 'info')
      return
    }
    await db.shopping.add({
      name: trimmed,
      amount: buildDealShoppingAmount(deal) || undefined,
      done: false,
      addedAt: Date.now(),
      store: deal.store?.trim() || undefined,
      price: deal.price > 0 ? deal.price : undefined,
      priceSource: 'angebot',
      category: dealCategory(deal),
      dealId: deal.id,
    })
    toast('Auf der Einkaufsliste')
  }

  async function handleDeleteDeal(id?: number) {
    if (id == null) return
    await db.deals.delete(id)
  }

  function renderDealCard(deal: Deal) {
    const score = deal.dealScore ?? 0
    const badge = scoreBadgeStyle(score)
    const meta = getDealDisplayMeta(deal)
    const exampleDishes = deal.id != null ? dishesByDealId[deal.id] : undefined

    return (
      <Card
        key={deal.id ?? `${deal.name}-${deal.addedAt}`}
        className="p-3.5"
      >
        <div className="flex items-start gap-3">
          <div
            className={cx(
              'flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl',
              badge.box,
            )}
          >
            {deal.refNormal == null && !deal.unlocks ? (
              // Kein Vergleichspreis bekannt → keine Bewertung statt irreführender 0
              <>
                <span className="num text-[20px] leading-none font-bold">–</span>
                <span className="mt-0.5 text-[9px] font-bold tracking-wide uppercase opacity-90">kein Vgl.</span>
              </>
            ) : (
              <>
                <span className="num text-[20px] leading-none font-bold">{formatScore(score)}</span>
                <span className="mt-0.5 text-[10px] font-bold tracking-wide uppercase opacity-90">{badge.sublabel}</span>
              </>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                <h3 className="text-[15px] leading-snug font-bold text-ink">{deal.name}</h3>
                {deal.brand && <span className="text-[13px] text-ink-3">{deal.brand}</span>}
                {deal.store && (
                  <span className="rounded-full bg-card-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2">
                    {deal.store}
                  </span>
                )}
                {deal.page != null && (
                  <span className="num text-[11px] font-medium text-ink-3">S. {deal.page}</span>
                )}
              </div>
              <button
                type="button"
                aria-label="Angebot korrigieren"
                onClick={() => openEditDeal(deal)}
                className="tap grid size-8 shrink-0 place-items-center rounded-full bg-card-2 text-ink-2 hover:text-ink"
              >
                <Pencil className="size-3.5" />
              </button>
            </div>

            {deal.product && (
              <p className="mt-0.5 line-clamp-2 text-[12px] text-ink-3">{deal.product}</p>
            )}

            <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="num text-[17px] font-bold text-ink">{formatEuro(deal.price)}</span>
              {meta.packSize && <span className="num text-[13px] text-ink-2">{meta.packSize}</span>}
            </div>

            {(meta.baseText || deal.unitPriceText || meta.normalPackPrice != null) && (
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-ink-3">
                {deal.unitPriceText ? (
                  <span className="num">{deal.unitPriceText}</span>
                ) : (
                  meta.baseText && <span className="num">{meta.baseText}</span>
                )}
                {deal.unitPriceText && meta.baseText && deal.unitPriceText !== meta.baseText && (
                  <span className="num">({meta.baseText})</span>
                )}
                {meta.normalPackPrice != null && (
                  <span className="num">statt ~{formatEuro(meta.normalPackPrice)}</span>
                )}
                {meta.discountPct != null && meta.discountPct > 0 && (
                  <span className="num font-semibold text-sage">−{meta.discountPct} %</span>
                )}
              </div>
            )}

            {(deal.verified || deal.uncertain || deal.loyalty || deal.edited) && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {deal.verified && !deal.uncertain && (
                  <span className="rounded-full bg-sage-soft/70 px-2 py-0.5 text-[11px] font-semibold text-sage">
                    Grundpreis geprüft
                  </span>
                )}
                {deal.uncertain && (
                  <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[11px] font-semibold text-amber">
                    Bitte prüfen
                  </span>
                )}
                {deal.loyalty && (
                  <span className="rounded-full bg-card-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2">
                    Nur mit App/Karte
                  </span>
                )}
                {deal.edited && (
                  <span className="rounded-full bg-card-2 px-2 py-0.5 text-[11px] font-medium text-ink-3">
                    korrigiert
                  </span>
                )}
              </div>
            )}

            {(deal.unlocks ?? 0) > 0 && (
              <p className="mt-1.5 flex items-center gap-1 text-[12px] font-medium text-sage">
                <Sparkles className="size-3.5 shrink-0" />
                <span>
                  schaltet <span className="num">{deal.unlocks}</span>{' '}
                  {deal.unlocks === 1 ? 'neues Gericht' : 'neue Gerichte'} frei
                </span>
              </p>
            )}

            {exampleDishes && exampleDishes.length > 0 && (
              <p className="mt-0.5 text-[12px] text-ink-3">z. B. {exampleDishes.join(', ')}</p>
            )}

            <div className="mt-3 flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="soft"
                size="sm"
                icon={<Plus className="size-3.5" />}
                onClick={(e) => {
                  e.stopPropagation()
                  void handleAddDealToShopping(deal)
                }}
              >
                Auf Einkaufsliste
              </Button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  void handleDeleteDeal(deal.id)
                }}
                aria-label={`${deal.name} löschen`}
                className="tap grid size-9 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-card-2 hover:text-berry"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          </div>
        </div>
      </Card>
    )
  }

  return (
    <div className="mt-4 space-y-4">
      {active.length > 0 && <DealRecipesCard stores={stores} />}

      <SpontanCheckCard />

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="sage"
          icon={<Upload className="size-4" />}
          onClick={() => setImportOpen(true)}
          className="flex-1"
        >
          Prospekt hinzufügen
        </Button>
        <IconButton label="Deal-Score erklärt" onClick={() => setInfoOpen(true)} className="size-12 shrink-0">
          <Info className="size-5" />
        </IconButton>
      </div>

      {dealData === undefined ? (
        <div className="space-y-3">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : (
        <>
          <SectionTitle
            action={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                loading={cleaning}
                disabled={expiredCount === 0}
                icon={<Trash2 className="size-3.5" />}
                onClick={() => void handleDeleteExpired()}
                className="px-2.5 text-[12px]"
              >
                Abgelaufene löschen
              </Button>
            }
          >
            {latestValidUntil ? `Gültig bis ${formatValidDate(latestValidUntil)}` : 'Aktuelle Angebote'}
          </SectionTitle>

          {active.length === 0 ? (
            <EmptyState
              icon={<Tag className="size-7" />}
              title={expiredCount > 0 ? 'Keine aktuellen Angebote' : 'Noch keine Angebote'}
              text={
                expiredCount > 0
                  ? `${expiredCount} ${expiredCount === 1 ? 'Angebot ist' : 'Angebote sind'} schon abgelaufen. Lad den neuen Prospekt hoch.`
                  : 'Lad einen Prospekt hoch (PDF oder Screenshots) – ich such dir die echten Deals raus.'
              }
              action={
                <Button type="button" variant="sage" icon={<Upload className="size-4" />} onClick={() => setImportOpen(true)}>
                  Prospekt hinzufügen
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {/* Filterleiste */}
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-3" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Angebote, Marken oder Produkttext suchen …"
                  className={cx(inputClass, 'pl-10 pr-10')}
                />
                {query && (
                  <button
                    type="button"
                    aria-label="Suche leeren"
                    onClick={() => setQuery('')}
                    className="tap absolute top-1/2 right-2.5 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:bg-card-2"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>

              {stores.length > 0 && (
                <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
                  <Chip
                    tone="sage"
                    active={effectiveStoreFilter === 'alle'}
                    onClick={() => setStoreFilter('alle')}
                  >
                    Alle Märkte
                  </Chip>
                  {stores.map((store) => (
                    <Chip
                      key={store}
                      tone="sage"
                      active={effectiveStoreFilter.toLowerCase() === store.toLowerCase()}
                      onClick={() => setStoreFilter(store)}
                    >
                      {store}
                    </Chip>
                  ))}
                </div>
              )}

              {categories.length > 1 && (
                <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
                  <Chip
                    tone="terra"
                    active={effectiveCategoryFilter === 'alle'}
                    onClick={() => setCategoryFilter('alle')}
                    className="h-8 px-3 text-[12px]"
                  >
                    Alle Kategorien
                  </Chip>
                  {categories.map((cat) => (
                    <Chip
                      key={cat}
                      tone="terra"
                      active={effectiveCategoryFilter === cat}
                      onClick={() => setCategoryFilter(cat)}
                      className="h-8 px-3 text-[12px]"
                    >
                      {PANTRY_CATEGORY_LABELS[cat]}
                    </Chip>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <div className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5">
                  <span className="shrink-0 text-[12px] font-semibold text-ink-3">Sortieren:</span>
                  {SORT_OPTIONS.map((opt) => (
                    <Chip
                      key={opt.id}
                      tone="sage"
                      active={sortBy === opt.id}
                      onClick={() => setSortBy(opt.id)}
                      className="h-8 px-3 text-[12px]"
                    >
                      {opt.label}
                    </Chip>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="num text-[12px] font-semibold text-ink-3">
                    {filtered.length} von {active.length} Angeboten
                  </span>
                  <Segmented
                    value={groupBy}
                    onChange={setGroupBy}
                    className="w-auto p-0.5 [&>button]:h-7 [&>button]:px-2.5 [&>button]:text-[11px]"
                    options={[
                      { value: 'none', label: 'Aus' },
                      { value: 'store', label: 'Markt' },
                      { value: 'category', label: 'Kategorie' },
                    ]}
                  />
                </div>
              </div>

              {filtered.length === 0 ? (
                <Card className="p-5 text-center">
                  <p className="text-[14px] text-ink-2">Keine passenden Angebote gefunden.</p>
                  {hasActiveFilters && (
                    <Button type="button" variant="soft" size="sm" onClick={resetFilters} className="mt-3">
                      Nichts gefunden – Filter zurücksetzen
                    </Button>
                  )}
                </Card>
              ) : (
                <div className="space-y-4">
                  {grouped.map((group) => (
                    <div key={group.key} className="space-y-2.5">
                      {group.title && (
                        <div className="flex items-center justify-between px-1 pt-1">
                          <h3 className="text-[13px] font-bold tracking-wide text-ink-2 uppercase">
                            {group.title}
                          </h3>
                          <span className="num text-[12px] font-semibold text-ink-3">
                            {group.items.length}
                          </span>
                        </div>
                      )}
                      {group.items.map(renderDealCard)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      <DealImportSheet open={importOpen} onClose={() => setImportOpen(false)} />

      <Sheet open={editingDeal !== null} onClose={() => setEditingDeal(null)} title="Angebot korrigieren">
        <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4 pb-2">
          <Field label="Produkt">
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className={inputClass}
              required
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Preis (€)">
              <input
                type="text"
                inputMode="decimal"
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
                placeholder="1,99"
                className={inputClass}
                required
              />
            </Field>
            <Field label="Menge">
              <input
                type="text"
                inputMode="decimal"
                value={editAmount}
                onChange={(e) => setEditAmount(e.target.value)}
                placeholder="500"
                className={inputClass}
              />
            </Field>
          </div>

          <div>
            <p className="mb-1.5 text-[13px] font-semibold text-ink-2">Einheit</p>
            <div className="flex flex-wrap gap-2">
              {UNIT_OPTIONS.map((u) => (
                <Chip
                  key={u}
                  tone="sage"
                  active={editUnit.toLowerCase() === u}
                  onClick={() => setEditUnit(editUnit.toLowerCase() === u ? '' : u)}
                  className="h-9 px-3.5 text-[13px]"
                >
                  {u === 'stk' ? 'Stk' : u}
                </Chip>
              ))}
            </div>
          </div>

          <Field label="Markt">
            <input
              type="text"
              value={editStore}
              onChange={(e) => setEditStore(e.target.value)}
              placeholder="z. B. REWE"
              className={inputClass}
            />
          </Field>

          <Button type="submit" variant="sage" className="w-full" loading={savingEdit}>
            Speichern
          </Button>
        </form>
      </Sheet>

      <Sheet open={infoOpen} onClose={() => setInfoOpen(false)} title="Deal-Score erklärt">
        <div className="space-y-4 pb-2">
          <p className="text-[15px] leading-relaxed text-ink-2">
            Rabatt gegen deinen eigenen Bon-Durchschnitt oder deutsche Normalpreise, Bonus wenn&apos;s neue Gerichte
            freischaltet.
          </p>
          <div className="grid grid-cols-3 gap-2">
            <Card className="p-3 text-center shadow-none">
              <span className="num mx-auto inline-flex rounded-xl bg-terra px-2.5 py-1 text-[13px] font-bold text-white">
                8–10
              </span>
              <p className="mt-1.5 text-[12px] font-semibold text-ink">Top-Deal</p>
            </Card>
            <Card className="p-3 text-center shadow-none">
              <span className="num mx-auto inline-flex rounded-xl bg-sage-soft px-2.5 py-1 text-[13px] font-bold text-sage">
                5–7,5
              </span>
              <p className="mt-1.5 text-[12px] font-semibold text-ink">Guter Preis</p>
            </Card>
            <Card className="p-3 text-center shadow-none">
              <span className="num mx-auto inline-flex rounded-xl bg-card-2 px-2.5 py-1 text-[13px] font-bold text-ink-3">
                &lt; 5
              </span>
              <p className="mt-1.5 text-[12px] font-semibold text-ink">Normal</p>
            </Card>
          </div>
        </div>
      </Sheet>
    </div>
  )
}
