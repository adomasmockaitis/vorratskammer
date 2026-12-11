/**
 * Rezept-Kosten, komplett lokal und deterministisch:
 *  - Zutat im Vorrat → kostet nichts mehr, aber "hätte gekostet" (Warenwert).
 *  - Gewürzregal/Staples → ignoriert.
 *  - Fehlende Zutat → bestes aktives Angebot (ganze Packungen), sonst Schätzung
 *    (eigener Bon-Preis, sonst Durchschnitt aus Supermarkt- und Discounter-Normalpreis).
 * Zwei Sichten: "Einkauf" = ganze Packungen der fehlenden Sachen, "Portion" = anteiliger Warenwert.
 */
import { db } from '../db/db'
import type { Deal, Recipe, RecipeIngredient } from '../types'
import { findRefPrice, pricePerBase, toBase, type BaseUnit } from './deals'
import { findFood, normalizeName } from './nutrition'

export type CostSource = 'vorrat' | 'regal' | 'angebot' | 'schaetzung' | 'unbekannt'

export interface CostLine {
  name: string
  grams: number
  source: CostSource
  /** € an der Kasse (ganze Packungen) – 0 bei Vorrat/Regal */
  shopCost: number
  /** anteiliger Warenwert der verbrauchten Menge */
  shareCost: number
  /** nur Vorrat: was die Menge gekostet hätte */
  valueCost?: number
  packs?: number
  packLabel?: string // z. B. "2 × 500 g"
  store?: string
  dealId?: number
  dealPrice?: number
  loyalty?: boolean
  uncertain?: boolean
  /** Ersparnis gegenüber Normalpreis (nur Angebot) */
  saving?: number
  /** Fehlt, liegt aber im Prospekt eines anderen Markts günstiger (nur wenn auf einen Markt gefiltert) */
  otherStoreDeal?: { store?: string; price: number; dealId?: number }
}

export interface RecipeCost {
  lines: CostLine[]
  portions: number
  /** Einkauf an der Kasse, ganze Packungen */
  shopTotal: number
  /** anteiliger Warenwert pro Portion (inkl. Vorrat) */
  portionCost: number
  /** Warenwert der Vorrats-Zutaten ("hätte gekostet") */
  pantryValue: number
  /** Gesamter Warenwert (anteilig) */
  fullValue: number
  /** Ersparnis durch Angebote */
  savings: number
  /** Zutaten ohne Preis (weder Angebot noch Referenz) */
  unknownCount: number
  /** genutzte Märkte (Angebote) */
  stores: string[]
  /** true, wenn alle fehlenden Zutaten einen Preis haben */
  complete: boolean
}

export interface CostContext {
  pantryNames: string[]
  shelfNames: string[]
  deals: Deal[]
  /** zuletzt bezahlter Grundpreis aus der Bon-Historie, Key = normalisierter Name */
  ownPrices: Map<string, { value: number; base: BaseUnit }>
  /** optional: nur Angebote dieses Markts */
  store?: string
}

export async function loadCostContext(store?: string, now = Date.now()): Promise<CostContext> {
  const [pantry, shelf, deals, prices] = await Promise.all([db.pantry.toArray(), db.shelf.toArray(), db.deals.toArray(), db.prices.orderBy('date').toArray()])
  const ownPrices = new Map<string, { value: number; base: BaseUnit }>()
  for (const p of prices) {
    const ppb = pricePerBase(p.price, p.amount, p.unit)
    if (ppb) ownPrices.set(p.name, ppb) // aufsteigend nach Datum → der neueste gewinnt
  }
  return {
    pantryNames: pantry.map((p) => p.name),
    shelfNames: shelf.filter((s) => s.status !== 'leer').map((s) => s.name),
    deals: deals.filter((d) => d.validUntil == null || d.validUntil >= now),
    ownPrices,
    store,
  }
}

/** Strenger Namensvergleich für Preise: keine Teilstring-Treffer ("Tomatenmark" ≠ "Tomaten"). */
export function samePriceItem(a: string, b: string): boolean {
  const na = normalizeName(a)
  const nb = normalizeName(b)
  if (!na || !nb) return false
  if (na === nb) return true
  const ra = findRefPrice(a)
  const rb = findRefPrice(b)
  if (ra && rb) return ra.key === rb.key
  const fa = findFood(a)
  const fb = findFood(b)
  if (fa && fb) return fa.key === fb.key
  // Kopfwort (letztes Wort, z. B. "Hähnchen-Brustfilet" ~ "Brustfilet") nur bei längeren Wörtern
  const last = (s: string) => s.split(/[\s-]+/).filter(Boolean).pop() ?? ''
  const la = last(na)
  const lb = last(nb)
  return la.length >= 5 && la === lb
}

const inList = (name: string, list: string[]) => list.some((x) => samePriceItem(name, x))

/** Menge in der Basis-Einheit (kg/l/Stück) für eine Grammzahl. */
function qtyIn(base: BaseUnit, grams: number, name: string) {
  if (base === 'stk') return grams / (findFood(name)?.pieceGrams ?? 100)
  return grams / 1000
}

/** Übliche Packung für Schätzungen: auf 250 g/ml bzw. 500 g/ml aufrunden, Stück aufrunden. */
function estimatePack(base: BaseUnit, qty: number): { qty: number; label: string } {
  if (base === 'stk') {
    const n = Math.max(1, Math.ceil(qty - 0.05))
    return { qty: n, label: `${n} Stk` }
  }
  const step = qty <= 0.25 ? 0.25 : 0.5
  const q = Math.max(step, Math.ceil((qty - 0.01) / step) * step)
  const small = base === 'kg' ? 'g' : 'ml'
  return { qty: q, label: q < 1 ? `${Math.round(q * 1000)} ${small}` : `${String(q).replace('.', ',')} ${base}` }
}

/** Schätz-Grundpreis: eigener Bon-Preis, sonst Mittel aus Supermarkt- und Discounter-Normalpreis. */
function estimatePrice(name: string, ctx: CostContext): { value: number; base: BaseUnit } | null {
  const own = ctx.ownPrices.get(normalizeName(name))
  if (own) return own
  const ref = findRefPrice(name)
  if (!ref) return null
  return { value: (ref.normal + ref.discounter) / 2, base: ref.unit }
}

interface DealOption {
  deal: Deal
  shopCost: number
  shareCost: number
  packs: number
  packLabel: string
  saving?: number
}

function dealOption(deal: Deal, grams: number, name: string): DealOption | null {
  const b = toBase(deal.amount, deal.unit)
  if (!b || b.qty <= 0) return null
  const need = qtyIn(b.base, grams, name)
  const packs = Math.max(1, Math.ceil(need / b.qty - 0.05))
  const unitPrice = deal.price / b.qty
  const shareCost = need * unitPrice
  const shopCost = packs * deal.price
  const saving = deal.refNormal ? Math.max(0, (deal.refNormal - unitPrice) * b.qty * packs) : undefined
  const size = deal.amount && deal.unit ? `${String(deal.amount).replace('.', ',')} ${deal.unit === 'stk' ? 'Stk' : deal.unit}` : 'Packung'
  return { deal, shopCost, shareCost, packs, packLabel: `${packs} × ${size}`, saving }
}

function bestDeal(name: string, grams: number, deals: Deal[]): DealOption | null {
  let best: DealOption | null = null
  for (const d of deals) {
    if (!samePriceItem(name, d.name)) continue
    const o = dealOption(d, grams, name)
    if (o && (!best || o.shopCost < best.shopCost)) best = o
  }
  return best
}

const r2 = (v: number) => Math.round(v * 100) / 100

export function computeRecipeCost(
  recipe: Pick<Recipe, 'ingredients' | 'basePortions'>,
  ctx: CostContext,
  portions = recipe.basePortions,
): RecipeCost {
  const factor = portions / Math.max(1, recipe.basePortions)
  const storeDeals = ctx.store ? ctx.deals.filter((d) => (d.store ?? '').toLowerCase() === ctx.store!.toLowerCase()) : ctx.deals
  const lines: CostLine[] = []

  for (const ing of recipe.ingredients as RecipeIngredient[]) {
    const grams = Math.max(0, ing.grams * factor)
    const base: CostLine = { name: ing.name, grams, source: 'unbekannt', shopCost: 0, shareCost: 0 }

    const inShelf = ing.isStaple || inList(ing.name, ctx.shelfNames)
    if (inShelf && !inList(ing.name, ctx.pantryNames)) {
      lines.push({ ...base, source: 'regal' })
      continue
    }

    if (inList(ing.name, ctx.pantryNames)) {
      const est = estimatePrice(ing.name, ctx)
      const deal = bestDeal(ing.name, grams, ctx.deals)
      const value = est ? qtyIn(est.base, grams, ing.name) * est.value : deal?.shareCost
      lines.push({ ...base, source: 'vorrat', shareCost: r2(value ?? 0), valueCost: value != null ? r2(value) : undefined })
      continue
    }

    const deal = bestDeal(ing.name, grams, storeDeals)
    if (deal) {
      lines.push({
        ...base,
        source: 'angebot',
        shopCost: r2(deal.shopCost),
        shareCost: r2(deal.shareCost),
        packs: deal.packs,
        packLabel: deal.packLabel,
        store: deal.deal.store,
        dealId: deal.deal.id,
        dealPrice: deal.deal.price,
        loyalty: deal.deal.loyalty,
        uncertain: deal.deal.uncertain,
        saving: deal.saving != null ? r2(deal.saving) : undefined,
      })
      continue
    }

    const est = estimatePrice(ing.name, ctx)
    const other = ctx.store ? bestDeal(ing.name, grams, ctx.deals) : null
    const otherStoreDeal = other ? { store: other.deal.store, price: r2(other.shopCost), dealId: other.deal.id } : undefined
    if (est) {
      const need = qtyIn(est.base, grams, ing.name)
      const pack = estimatePack(est.base, need)
      lines.push({
        ...base,
        source: 'schaetzung',
        shopCost: r2(pack.qty * est.value),
        shareCost: r2(need * est.value),
        packLabel: `ca. ${pack.label}`,
        otherStoreDeal,
      })
    } else {
      lines.push({ ...base, otherStoreDeal })
    }
  }

  const sum = (f: (l: CostLine) => number) => r2(lines.reduce((a, l) => a + f(l), 0))
  const fullValue = sum((l) => l.shareCost)
  const stores = [...new Set(lines.filter((l) => l.source === 'angebot' && l.store).map((l) => l.store!))]
  const unknownCount = lines.filter((l) => l.source === 'unbekannt').length
  return {
    lines,
    portions,
    shopTotal: sum((l) => l.shopCost),
    portionCost: r2(fullValue / Math.max(1, portions)),
    pantryValue: sum((l) => l.valueCost ?? 0),
    fullValue,
    savings: sum((l) => l.saving ?? 0),
    unknownCount,
    stores,
    complete: unknownCount === 0,
  }
}

export const euro = (v: number) => `${v.toFixed(2).replace('.', ',')} €`
