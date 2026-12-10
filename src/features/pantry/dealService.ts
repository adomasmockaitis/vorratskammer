import { extractDeals, rateDealUnlocks, type RawDeal } from '../../ai/tasks'
import { AiExhaustedError, AiKeyError } from '../../ai/aiRouter'
import { applianceLabel } from '../../app/constants'
import { db } from '../../db/db'
import { DAY_MS } from '../../lib/dates'
import { formatBase, rateDeal, toBase, type DealRating } from '../../lib/deals'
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
  raw: RawDeal
  store?: string
  validUntil?: string
}

export interface DealImportResult {
  savedCount: number
  topCount: number
  dishesByDealId: Record<number, string[]>
}

/**
 * PDF-Prospekt auslesen: bevorzugt direkt als PDF an Gemini (erkennt Layout, Preise und Produkte
 * zusammen). Zu groß oder abgelehnt → eingebetteter Text, sonst gerenderte Seiten.
 */
async function extractDealsFromPdf(pdf: File) {
  if (pdf.size <= 14 * 1024 * 1024) {
    try {
      const res = await extractDeals({ pdf })
      if (res.deals.length > 0) return res
    } catch (e) {
      if (e instanceof AiKeyError || e instanceof AiExhaustedError) throw e
    }
  }
  const { extractPdfText, renderPdfPages } = await import('../../lib/pdf')
  const text = await extractPdfText(pdf)
  if (text.trim().length > 200) {
    const res = await extractDeals({ text })
    if (res.deals.length > 0) return res
  }
  return extractDeals({ images: await renderPdfPages(pdf, 12) })
}

export async function importDealsFromFiles(
  files: File[],
  onProgress?: (status: string) => void,
): Promise<DealImportResult> {
  const pdfs = files.filter((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'))
  const images = files.filter((f) => f.type.startsWith('image/'))

  const extracted: ExtractedDealEntry[] = []

  for (const pdf of pdfs) {
    onProgress?.('Schnüffle durch den Prospekt …')
    const res = await extractDealsFromPdf(pdf)
    for (const raw of res.deals) {
      extracted.push({ raw, store: res.store, validUntil: res.validUntil })
    }
  }

  if (images.length > 0) {
    onProgress?.('Schnüffle durch den Prospekt …')
    const res = await extractDeals({ images })
    for (const raw of res.deals) {
      extracted.push({ raw, store: res.store, validUntil: res.validUntil })
    }
  }

  const cookable = extracted.filter((e) => e.raw.cookable === true)
  if (!cookable.length) {
    return { savedCount: 0, topCount: 0, dishesByDealId: {} }
  }

  const ratings: DealRating[] = await Promise.all(
    cookable.map((entry) =>
      rateDeal({
        name: entry.raw.name,
        price: entry.raw.price,
        amount: entry.raw.amount,
        unit: entry.raw.unit,
        cookable: true,
        unlocks: 0,
      }),
    ),
  )

  const top12Indices = cookable
    .map((_, idx) => idx)
    .sort((a, b) => ratings[b].score - ratings[a].score)
    .slice(0, 12)

  const unlocksByIndex = new Map<number, number>()
  const dishesByIndex = new Map<number, string[]>()

  if (top12Indices.length > 0) {
    const { pantryNames, shelfNames } = await loadKitchenContext()
    onProgress?.('Schnüffle durch den Prospekt …')
    const top12Names = top12Indices.map((idx) => cookable[idx].raw.name)
    const unlockRes = await rateDealUnlocks(top12Names, pantryNames, shelfNames)

    const matchByKey = new Map<string, { unlocks: number; dishes: string[] }>()
    for (const item of unlockRes.items) {
      const lowerKey = item.name.trim().toLowerCase()
      const normKey = normalizeName(item.name)
      const val = {
        unlocks: Math.max(0, Math.round(item.unlocks || 0)),
        dishes: (item.dishes ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 3),
      }
      if (lowerKey && !matchByKey.has(lowerKey)) matchByKey.set(lowerKey, val)
      if (normKey && !matchByKey.has(normKey)) matchByKey.set(normKey, val)
    }

    await Promise.all(
      top12Indices.map(async (idx) => {
        const entry = cookable[idx]
        const lowerKey = entry.raw.name.trim().toLowerCase()
        const normKey = normalizeName(entry.raw.name)
        const matched = matchByKey.get(lowerKey) ?? matchByKey.get(normKey)
        const unlocks = matched?.unlocks ?? 0
        unlocksByIndex.set(idx, unlocks)
        if (matched?.dishes.length) {
          dishesByIndex.set(idx, matched.dishes)
        }
        ratings[idx] = await rateDeal({
          name: entry.raw.name,
          price: entry.raw.price,
          amount: entry.raw.amount,
          unit: entry.raw.unit,
          cookable: true,
          unlocks,
        })
      }),
    )
  }

  const now = Date.now()
  const dishesByDealId: Record<number, string[]> = {}
  let topCount = 0

  for (let idx = 0; idx < cookable.length; idx++) {
    const entry = cookable[idx]
    const rating = ratings[idx]
    const unlocks = unlocksByIndex.get(idx) ?? 0
    if (rating.score >= 8) topCount++

    const dealRow: Deal = {
      name: entry.raw.name.trim(),
      brand: entry.raw.brand?.trim() || undefined,
      store: entry.store?.trim() || undefined,
      price: entry.raw.price,
      amount: entry.raw.amount,
      unit: entry.raw.unit,
      pricePerBase: rating.pricePerBase,
      dealScore: rating.score,
      refNormal: rating.refNormal,
      unlocks,
      category: entry.raw.category,
      validUntil: parseValidUntil(entry.validUntil, now),
      addedAt: now,
    }

    const id = await db.deals.add(dealRow)
    const dishes = dishesByIndex.get(idx)
    if (id != null && dishes?.length) {
      dishesByDealId[id] = dishes
    }
  }

  return {
    savedCount: cookable.length,
    topCount,
    dishesByDealId,
  }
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
