import { extractDealsPages, rateDealUnlocks, verifyDealsPage, type PageDeal } from '../../ai/tasks'
import { AiExhaustedError, AiKeyError } from '../../ai/aiRouter'
import { applianceLabel } from '../../app/constants'
import { db } from '../../db/db'
import { DAY_MS } from '../../lib/dates'
import { checkDeal, deriveAmountFromUnitPrice, formatBase, rateDeal, toBase, type DealRating } from '../../lib/deals'
import { compressImage } from '../../lib/image'
import { normalizeName } from '../../lib/nutrition'
import type { Deal, Timestamp } from '../../types'

export const SPONTAN_STORAGE_KEY = 'vk.spontan'
const MAX_SPONTAN_RECENTS = 6

export function parseProductInput(raw: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of raw.split(/[,;+\n]+/)) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(trimmed)
  }
  return out
}

export function loadRecentSpontan(): string[] {
  try {
    const raw = localStorage.getItem(SPONTAN_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const seen = new Set<string>()
    const out: string[] = []
    for (const item of parsed) {
      if (typeof item !== 'string') continue
      const trimmed = item.trim()
      if (!trimmed) continue
      const key = trimmed.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      out.push(trimmed)
      if (out.length >= MAX_SPONTAN_RECENTS) break
    }
    return out
  } catch {
    return []
  }
}

export function saveRecentSpontan(products: string[]): string[] {
  const existing = loadRecentSpontan()
  const seen = new Set<string>()
  const merged: string[] = []
  for (const item of [...products, ...existing]) {
    const trimmed = item.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    merged.push(trimmed)
    if (merged.length >= MAX_SPONTAN_RECENTS) break
  }
  try {
    localStorage.setItem(SPONTAN_STORAGE_KEY, JSON.stringify(merged))
  } catch {
    // ignore storage quota errors
  }
  return merged
}

/**
 * Gültig-bis aus der KI-Antwort. Liegt das Datum in der Vergangenheit (typisch: falsches Jahr geraten,
 * weil auf Prospekten meist nur "bis 14.12." steht), wird das nächste passende Datum ab heute genommen;
 * sonst 7 Tage ab jetzt. Frisch importierte Angebote verschwinden so nie sofort.
 */
export function parseValidUntil(raw?: string, now = Date.now()): Timestamp {
  const s = raw?.trim() ?? ''
  let y: number | undefined, m: number | undefined, day: number | undefined
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)
  if (match) [y, m, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  else if ((match = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})?/.exec(s))) {
    day = Number(match[1])
    m = Number(match[2])
    y = match[3] ? Number(match[3].length === 2 ? `20${match[3]}` : match[3]) : undefined
  }
  if (m && day && m >= 1 && m <= 12 && day >= 1 && day <= 31) {
    const startToday = new Date(now)
    startToday.setHours(0, 0, 0, 0)
    const build = (year: number) => new Date(year, m! - 1, day!, 23, 59, 59, 999).getTime()
    let ts = build(y ?? startToday.getFullYear())
    if (ts < startToday.getTime()) ts = build(startToday.getFullYear())
    if (ts < startToday.getTime()) ts = build(startToday.getFullYear() + 1)
    // Mehr als 6 Wochen in der Zukunft ist für einen Prospekt unplausibel
    if (ts - now <= 42 * DAY_MS) return ts
  }
  return now + 7 * DAY_MS
}

/** Repariert Angebote, die durch ein falsch geratenes Jahr sofort abgelaufen waren. */
export async function repairFreshExpiredDeals(now = Date.now()): Promise<number> {
  const broken = await db.deals.filter((d) => d.validUntil != null && d.validUntil < d.addedAt).toArray()
  for (const d of broken) await db.deals.update(d.id!, { validUntil: Math.max(d.addedAt + 7 * DAY_MS, now + DAY_MS) })
  return broken.length
}

export function formatEuro(v: number): string {
  return `${v.toFixed(2).replace('.', ',')} €`
}

export function formatScore(score: number): string {
  return score % 1 === 0 ? String(score) : score.toFixed(1).replace('.', ',')
}

export function formatPackSize(amount?: number, unit?: string): string | null {
  const trimmedUnit = unit?.trim()
  if (!trimmedUnit) return null
  const lower = trimmedUnit.toLowerCase()
  const displayUnit = lower === 'stk' || lower === 'stück' ? 'Stk' : trimmedUnit
  const qty = amount != null && Number.isFinite(amount) && amount > 0 ? amount : 1
  const formattedQty = Number.isInteger(qty) ? String(qty) : String(qty).replace('.', ',')
  return `${formattedQty} ${displayUnit}`
}

export function formatValidDate(ts: Timestamp): string {
  return new Intl.DateTimeFormat('de-DE', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(ts))
}

export function buildDealShoppingAmount(deal: Pick<Deal, 'amount' | 'unit' | 'store'>): string {
  const pack = formatPackSize(deal.amount, deal.unit)
  const storeTag = deal.store?.trim() ? `Angebot ${deal.store.trim()}` : 'Angebot'
  return [pack, storeTag].filter(Boolean).join(' · ')
}

export interface DealDisplayMeta {
  packSize: string | null
  baseText: string | null
  normalPackPrice: number | null
  discountPct: number | null
}

export function getDealDisplayMeta(deal: Pick<Deal, 'price' | 'amount' | 'unit' | 'pricePerBase' | 'refNormal'>): DealDisplayMeta {
  const packSize = formatPackSize(deal.amount, deal.unit)
  const baseInfo = toBase(deal.amount, deal.unit)
  const baseText = deal.pricePerBase != null && baseInfo ? formatBase(deal.pricePerBase, baseInfo.base) : null
  const normalPackPrice = deal.refNormal != null && baseInfo ? deal.refNormal * baseInfo.qty : null
  const discountPct =
    deal.refNormal != null && deal.refNormal > 0 && deal.pricePerBase != null
      ? Math.round((1 - deal.pricePerBase / deal.refNormal) * 100)
      : null

  return {
    packSize,
    baseText,
    normalPackPrice,
    discountPct,
  }
}

export interface KitchenContext {
  pantryNames: string[]
  shelfNames: string[]
  applianceLabels: string[]
  dislikes: string[]
}

export async function loadKitchenContext(): Promise<KitchenContext> {
  const [pantry, shelf, profile, dislikePrefs] = await Promise.all([
    db.pantry.toArray(),
    db.shelf.toArray(),
    db.profile.get('me'),
    db.preferences.where('kind').equals('mag_nicht').toArray(),
  ])

  const pantryNames = pantry.map((p) => p.name.trim()).filter(Boolean)
  const shelfNames = shelf
    .filter((s) => s.status !== 'leer')
    .map((s) => s.name.trim())
    .filter(Boolean)
  const applianceLabels = (profile?.appliances ?? ['herd']).map(applianceLabel)

  const seenDislikes = new Set<string>()
  const dislikes: string[] = []
  for (const entry of [...(profile?.dislikes ?? []), ...dislikePrefs.map((p) => p.label)]) {
    const trimmed = entry.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seenDislikes.has(key)) continue
    seenDislikes.add(key)
    dislikes.push(trimmed)
  }

  return {
    pantryNames,
    shelfNames,
    applianceLabels,
    dislikes,
  }
}

interface ExtractedDealEntry {
  raw: PageDeal
  price: number
  amount: number
  unit: string
  verified: boolean
  uncertain: boolean
  page: number
}

export interface DealImportResult {
  savedCount: number
  topCount: number
  uncertainCount: number
  failedPages: number
  totalPages: number
  store?: string
  dishesByDealId: Record<number, string[]>
}

export interface DealImportProgress {
  text: string
  page?: number
  total?: number
}

type PageSource = { label: string; render: () => Promise<Blob> }

async function collectPages(files: File[]): Promise<{ pages: PageSource[]; cleanup: () => void }> {
  const pages: PageSource[] = []
  const cleanups: (() => void)[] = []
  for (const f of files) {
    const isPdf = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    if (isPdf) {
      const { openPdfPages } = await import('../../lib/pdf')
      const doc = await openPdfPages(f)
      cleanups.push(() => void doc.destroy())
      for (let p = 1; p <= doc.numPages; p++) pages.push({ label: `${f.name} S. ${p}`, render: () => doc.render(p) })
    } else if (f.type.startsWith('image/')) {
      // Screenshots: nur verkleinern, wenn sehr groß – kleine Preisziffern sollen lesbar bleiben
      pages.push({ label: f.name, render: async () => (f.size > 3_000_000 ? compressImage(f, 2000, 0.88) : f) })
    }
  }
  return { pages, cleanup: () => cleanups.forEach((c) => c()) }
}

const regularOf = (e: ExtractedDealEntry) => {
  const v = Number((e.raw.regularPriceText ?? '').replace(',', '.').replace(/[^\d.]/g, ''))
  return v > e.price && v < e.price * 4 ? v : undefined
}

const mostCommon = (vals: (string | undefined)[]) => {
  const counts = new Map<string, number>()
  for (const v of vals) if (v?.trim()) counts.set(v.trim(), (counts.get(v.trim()) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
}

/** Prüft die Angebote einer Seite gegen den gedruckten Grundpreis und lässt Unstimmiges nachprüfen. */
async function finishPage(image: Blob, pageNo: number, deals: PageDeal[], onVerify: () => void) {
  const checks = deals.map((d) => checkDeal(d))
  const flaggedIdx = deals.map((_, i) => i).filter((i) => checks[i].consistent === false && deals[i].cookable)
  const finalDeals = [...deals]
  const finalChecks = [...checks]
  if (flaggedIdx.length) {
    onVerify()
    try {
      const v = await verifyDealsPage(image, flaggedIdx.map((i) => deals[i]))
      flaggedIdx.forEach((origIdx, k) => {
        const orig = deals[origIdx]
        const cand = v.deals.length === flaggedIdx.length ? v.deals[k] : v.deals.find((x) => x.product.trim() === orig.product.trim())
        if (!cand) return
        const c = checkDeal(cand)
        // Nur übernehmen, wenn der neue Stand besser (stimmig) oder zumindest lesbar ist
        if (c.consistent === true || (c.price && !checks[origIdx].price)) {
          finalDeals[origIdx] = { ...orig, ...cand, cookable: orig.cookable, name: orig.name || cand.name }
          finalChecks[origIdx] = c
        }
      })
    } catch (e) {
      if (e instanceof AiKeyError) throw e
      // Prüfdurchgang fehlgeschlagen → Erstlesung behalten, unstimmige werden unten markiert
    }
  }
  const out: ExtractedDealEntry[] = []
  finalDeals.forEach((d, i) => {
    const c = finalChecks[i]
    if (!c.price) return // kein lesbarer Preis (z. B. nur in der App) → weglassen
    let amount = c.amount
    let unit = c.unit
    let uncertain = false
    if (c.consistent === false && c.printed) {
      const derived = deriveAmountFromUnitPrice(c.price, c.printed)
      amount = derived.amount
      unit = derived.unit
      uncertain = true
    }
    out.push({ raw: d, price: c.price, amount, unit, verified: c.consistent === true, uncertain, page: pageNo })
  })
  return out
}

/** Seiten pro Anfrage: wenige Anfragen, aber ein Ausfall kostet nur ein Paket, und die Antwort bleibt kurz genug. */
const PAGES_PER_REQUEST = 6

export async function importDealsFromFiles(files: File[], onProgress?: (p: DealImportProgress) => void): Promise<DealImportResult> {
  const today = new Date().toISOString().slice(0, 10)
  const { pages, cleanup } = await collectPages(files)
  const extracted: ExtractedDealEntry[] = []
  const stores: (string | undefined)[] = []
  const validUntils: (string | undefined)[] = []
  let failedPages = 0
  let failStreak = 0
  const total = pages.length

  /** Eine Anfrage; bei "alle Modelle ausgelastet" kurz warten, nach 3 Fehlschlägen in Folge aufgeben. */
  const request = async (batch: { pageNo: number; image: Blob }[]) => {
    try {
      const res = await extractDealsPages(batch, today)
      failStreak = 0
      return res
    } catch (e) {
      if (e instanceof AiKeyError) throw e
      failStreak++
      if (e instanceof AiExhaustedError && failStreak < 3) await new Promise((r) => setTimeout(r, 15000))
      return null
    }
  }

  try {
    for (let start = 0; start < total; start += PAGES_PER_REQUEST) {
      if (failStreak >= 3) {
        failedPages += total - start
        break
      }
      const nos = Array.from({ length: Math.min(PAGES_PER_REQUEST, total - start) }, (_, k) => start + k + 1)
      const label = nos.length === 1 ? `Seite ${nos[0]}` : `Seiten ${nos[0]}–${nos[nos.length - 1]}`
      onProgress?.({ text: `Lese ${label} von ${total} …`, page: nos[0], total })
      const batch: { pageNo: number; image: Blob }[] = []
      for (const no of nos) batch.push({ pageNo: no, image: await pages[no - 1].render() })

      // Paket lesen; liefert das Modell nur für wenige Seiten etwas (Paket "verschluckt"), Seiten einzeln nachlesen
      const byPage = new Map<number, PageDeal[]>()
      const res = await request(batch)
      const covered = new Set(res?.deals.map((d) => d.page))
      const usable = res && (batch.length === 1 || covered.size >= Math.ceil(batch.length / 2))
      if (usable) {
        for (const d of res.deals) byPage.set(d.page, [...(byPage.get(d.page) ?? []), d])
        stores.push(res.store)
        validUntils.push(res.validUntil)
      } else {
        for (const b of batch) {
          if (failStreak >= 3) {
            failedPages++
            continue
          }
          onProgress?.({ text: `Lese Seite ${b.pageNo} von ${total} einzeln nach …`, page: b.pageNo, total })
          const single = batch.length > 1 ? await request([b]) : null
          if (!single) {
            failedPages++
            continue
          }
          byPage.set(b.pageNo, single.deals)
          stores.push(single.store)
          validUntils.push(single.validUntil)
        }
      }

      for (const b of batch) {
        const deals = byPage.get(b.pageNo)
        if (!deals?.length) continue
        const entries = await finishPage(b.image, b.pageNo, deals, () =>
          onProgress?.({ text: `Prüfe Preise auf Seite ${b.pageNo} von ${total} …`, page: b.pageNo, total }),
        )
        extracted.push(...entries)
      }
    }
  } finally {
    cleanup()
  }
  if (!extracted.length && failedPages === total && total > 0) throw new AiExhaustedError([])

  const store = mostCommon(stores)
  const validUntil = mostCommon(validUntils)

  // Doppelte (gleiches Produkt, gleicher Preis, gleiche Menge – z. B. auf Titel- und Innenseite) zusammenfassen
  const seen = new Set<string>()
  const cookable = extracted.filter((e) => {
    if (!e.raw.cookable) return false
    const key = `${normalizeName(e.raw.name)}|${e.price}|${e.amount}${e.unit}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  if (!cookable.length) {
    return { savedCount: 0, topCount: 0, uncertainCount: 0, failedPages, totalPages: pages.length, store, dishesByDealId: {} }
  }

  onProgress?.({ text: 'Bewerte die Angebote …' })
  const ratings: DealRating[] = await Promise.all(
    cookable.map((entry) => rateDeal({ name: entry.raw.name, price: entry.price, amount: entry.amount, unit: entry.unit, cookable: true, unlocks: 0, regularPrice: regularOf(entry) })),
  )

  const top12Indices = cookable
    .map((_, idx) => idx)
    .sort((a, b) => ratings[b].score - ratings[a].score)
    .slice(0, 12)

  const unlocksByIndex = new Map<number, number>()
  const dishesByIndex = new Map<number, string[]>()

  if (top12Indices.length > 0) {
    try {
      const { pantryNames, shelfNames } = await loadKitchenContext()
      const unlockRes = await rateDealUnlocks(top12Indices.map((idx) => cookable[idx].raw.name), pantryNames, shelfNames)
      const matchByKey = new Map<string, { unlocks: number; dishes: string[] }>()
      for (const item of unlockRes.items) {
        const val = {
          unlocks: Math.max(0, Math.round(item.unlocks || 0)),
          dishes: (item.dishes ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 3),
        }
        for (const k of [item.name.trim().toLowerCase(), normalizeName(item.name)]) if (k && !matchByKey.has(k)) matchByKey.set(k, val)
      }
      await Promise.all(
        top12Indices.map(async (idx) => {
          const entry = cookable[idx]
          const matched = matchByKey.get(entry.raw.name.trim().toLowerCase()) ?? matchByKey.get(normalizeName(entry.raw.name))
          const unlocks = matched?.unlocks ?? 0
          unlocksByIndex.set(idx, unlocks)
          if (matched?.dishes.length) dishesByIndex.set(idx, matched.dishes)
          ratings[idx] = await rateDeal({ name: entry.raw.name, price: entry.price, amount: entry.amount, unit: entry.unit, cookable: true, unlocks, regularPrice: regularOf(entry) })
        }),
      )
    } catch (e) {
      if (e instanceof AiKeyError) throw e
      // Bonus "schaltet Gerichte frei" ist optional – Angebote trotzdem speichern
    }
  }

  const now = Date.now()
  const importId = `imp-${now}`
  // Neuer Prospekt desselben Markts ersetzt die alten (nicht von Hand korrigierten) Angebote
  if (store) {
    const old = await db.deals.filter((d) => (d.store ?? '').toLowerCase() === store.toLowerCase() && !d.edited).primaryKeys()
    if (old.length) await db.deals.bulkDelete(old)
  }

  const dishesByDealId: Record<number, string[]> = {}
  let topCount = 0
  let uncertainCount = 0
  const validTs = parseValidUntil(validUntil, now)

  for (let idx = 0; idx < cookable.length; idx++) {
    const entry = cookable[idx]
    const rating = ratings[idx]
    if (rating.score >= 8 && !entry.uncertain) topCount++
    if (entry.uncertain) uncertainCount++
    const dealRow: Deal = {
      name: entry.raw.name.trim(),
      brand: entry.raw.brand?.trim() || undefined,
      store: store || undefined,
      price: entry.price,
      amount: entry.amount,
      unit: entry.unit,
      pricePerBase: rating.pricePerBase,
      dealScore: rating.score,
      refNormal: rating.refNormal,
      unlocks: unlocksByIndex.get(idx) ?? 0,
      category: entry.raw.category,
      validUntil: validTs,
      addedAt: now,
      product: entry.raw.product?.trim() || undefined,
      unitPriceText: entry.raw.unitPriceText?.trim() || undefined,
      loyalty: entry.raw.loyalty || undefined,
      verified: entry.verified || undefined,
      uncertain: entry.uncertain || undefined,
      page: entry.page,
      importId,
    }
    const id = await db.deals.add(dealRow)
    const dishes = dishesByIndex.get(idx)
    if (id != null && dishes?.length) dishesByDealId[id] = dishes
  }

  return { savedCount: cookable.length, topCount, uncertainCount, failedPages, totalPages: pages.length, store, dishesByDealId }
}

/** Von Hand korrigiertes Angebot neu bewerten und speichern. */
export async function updateDeal(id: number, patch: { name?: string; price: number; amount?: number; unit?: string; store?: string }) {
  const d = await db.deals.get(id)
  if (!d) return
  const next = { ...d, ...patch }
  const rating = await rateDeal({ name: next.name, price: next.price, amount: next.amount, unit: next.unit, cookable: true, unlocks: d.unlocks })
  await db.deals.update(id, {
    ...patch,
    pricePerBase: rating.pricePerBase,
    dealScore: rating.score,
    refNormal: rating.refNormal,
    uncertain: false,
    edited: true,
  })
}

export async function deleteExpiredDeals(now = Date.now()): Promise<number> {
  const all = await db.deals.toArray()
  const expiredIds = all
    .filter((d) => d.validUntil != null && d.validUntil < now)
    .map((d) => d.id)
    .filter((id): id is number => id != null)
  if (!expiredIds.length) return 0
  await db.deals.bulkDelete(expiredIds)
  return expiredIds.length
}
