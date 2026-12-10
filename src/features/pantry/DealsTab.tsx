import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Info, Plus, Sparkles, Tag, Trash2, Upload } from 'lucide-react'
import { db } from '../../db/db'
import type { Deal } from '../../types'
import {
  Button,
  Card,
  Chip,
  EmptyState,
  IconButton,
  SectionTitle,
  Sheet,
  Skeleton,
  cx,
  toast,
} from '../../ui/kit'
import { DealImportSheet } from './DealImportSheet'
import { SpontanCheckCard } from './SpontanCheckCard'
import {
  buildDealShoppingAmount,
  deleteExpiredDeals,
  repairFreshExpiredDeals,
  formatEuro,
  formatScore,
  formatValidDate,
  getDealDisplayMeta,
} from './dealService'
import { addToShoppingList } from './pantryService'

function scoreBadgeStyle(score: number): { box: string; sublabel: string } {
  if (score >= 8) {
    return { box: 'bg-terra text-white', sublabel: 'Top' }
  }
  if (score >= 5) {
    return { box: 'bg-sage-soft text-sage', sublabel: '/10' }
  }
  return { box: 'bg-card-2 text-ink-3', sublabel: '/10' }
}

export function DealsTab() {
  const [importOpen, setImportOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [filter, setFilter] = useState<string>('alle')
  const [cleaning, setCleaning] = useState(false)
  const [dishesByDealId, setDishesByDealId] = useState<Record<number, string[]>>({})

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
    return list
  }, [active])

  const effectiveFilter = useMemo(() => {
    if (filter.startsWith('store:')) {
      const target = filter.slice(6).toLowerCase()
      const exists = stores.some((s) => s.toLowerCase() === target)
      return exists ? filter : 'alle'
    }
    return filter
  }, [filter, stores])

  const filtered = useMemo(() => {
    if (effectiveFilter === 'top') {
      return active.filter((d) => (d.dealScore ?? 0) >= 7)
    }
    if (effectiveFilter.startsWith('store:')) {
      const target = effectiveFilter.slice(6).toLowerCase()
      return active.filter((d) => d.store?.trim().toLowerCase() === target)
    }
    return active
  }, [active, effectiveFilter])

  const latestValidUntil = useMemo(() => {
    let maxTs = 0
    for (const d of active) {
      if (d.validUntil != null && d.validUntil > maxTs) {
        maxTs = d.validUntil
      }
    }
    return maxTs > 0 ? maxTs : null
  }, [active])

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
    const amount = buildDealShoppingAmount(deal)
    const status = await addToShoppingList(deal.name, amount)
    toast(status === 'added' ? 'Auf der Einkaufsliste' : 'Schon auf der Einkaufsliste', status === 'added' ? 'ok' : 'info')
  }

  async function handleDeleteDeal(id?: number) {
    if (id == null) return
    await db.deals.delete(id)
  }

  return (
    <div className="mt-4 space-y-4">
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
            <>
              <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
                <Chip tone="sage" active={effectiveFilter === 'alle'} onClick={() => setFilter('alle')}>
                  Alle <span className="num opacity-80">{active.length}</span>
                </Chip>
                <Chip tone="terra" active={effectiveFilter === 'top'} onClick={() => setFilter('top')}>
                  Top (≥7)
                </Chip>
                {stores.map((store) => {
                  const key = `store:${store}`
                  return (
                    <Chip
                      key={store}
                      tone="sage"
                      active={effectiveFilter.toLowerCase() === key.toLowerCase()}
                      onClick={() => setFilter(key)}
                    >
                      {store}
                    </Chip>
                  )
                })}
              </div>

              {filtered.length === 0 ? (
                <Card className="p-5 text-center">
                  <p className="text-[14px] text-ink-2">Keine Angebote in diesem Filter.</p>
                  <Button type="button" variant="soft" size="sm" onClick={() => setFilter('alle')} className="mt-3">
                    Alle anzeigen
                  </Button>
                </Card>
              ) : (
                <div className="space-y-2.5">
                  {filtered.map((deal) => {
                    const score = deal.dealScore ?? 0
                    const badge = scoreBadgeStyle(score)
                    const meta = getDealDisplayMeta(deal)
                    const exampleDishes = deal.id != null ? dishesByDealId[deal.id] : undefined

                    return (
                      <Card key={deal.id ?? `${deal.name}-${deal.addedAt}`} className="p-3.5">
                        <div className="flex items-start gap-3">
                          <div
                            className={cx(
                              'flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl',
                              badge.box,
                            )}
                          >
                            <span className="num text-[20px] leading-none font-bold">{formatScore(score)}</span>
                            <span className="mt-0.5 text-[10px] font-bold tracking-wide uppercase opacity-90">
                              {badge.sublabel}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                              <h3 className="text-[15px] leading-snug font-bold text-ink">{deal.name}</h3>
                              {deal.brand && <span className="text-[13px] text-ink-3">{deal.brand}</span>}
                              {deal.store && (
                                <span className="rounded-full bg-card-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2">
                                  {deal.store}
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                              <span className="num text-[17px] font-bold text-ink">{formatEuro(deal.price)}</span>
                              {meta.packSize && <span className="num text-[13px] text-ink-2">{meta.packSize}</span>}
                            </div>

                            {(meta.baseText || meta.normalPackPrice != null) && (
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-ink-3">
                                {meta.baseText && <span className="num">{meta.baseText}</span>}
                                {meta.normalPackPrice != null && (
                                  <span className="num">statt ~{formatEuro(meta.normalPackPrice)}</span>
                                )}
                                {meta.discountPct != null && meta.discountPct > 0 && (
                                  <span className="num font-semibold text-sage">−{meta.discountPct} %</span>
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
                                onClick={() => void handleAddDealToShopping(deal)}
                              >
                                Auf Einkaufsliste
                              </Button>

                              <button
                                type="button"
                                onClick={() => void handleDeleteDeal(deal.id)}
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
                  })}
                </div>
              )}
            </>
          )}
        </>
      )}

      <DealImportSheet
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(next) => setDishesByDealId((prev) => ({ ...prev, ...next }))}
      />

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
