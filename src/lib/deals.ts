/**
 * Deal-Score (0–10) für Prospekt-Angebote.
 *  1. Grundpreis normieren (€/kg, €/l, €/Stk).
 *  2. Referenz: eigene Bon-Historie (Median), sonst deutsche Normalpreise (REFERENCE_PRICES).
 *  3. Rabatt × 20 → max. 8 Punkte; günstiger als der Discounter-Normalpreis → +1.
 *  4. Bonus bis +2, wenn das Angebot mit dem Vorrat neue Gerichte freischaltet.
 */
import { db } from '../db/db'
import { normalizeName } from './nutrition'
import { REFERENCE_PRICES, type RefPrice } from './referencePrices'

export type BaseUnit = 'kg' | 'l' | 'stk'

export function toBase(amount: number | undefined, unit: string | undefined): { qty: number; base: BaseUnit } | null {
  const u = (unit ?? '').toLowerCase()
  const a = amount && amount > 0 ? amount : 1
  if (u === 'g') return { qty: a / 1000, base: 'kg' }
  if (u === 'kg') return { qty: a, base: 'kg' }
  if (u === 'ml') return { qty: a / 1000, base: 'l' }
  if (u === 'l') return { qty: a, base: 'l' }
  if (u === 'stk' || u === 'stück') return { qty: a, base: 'stk' }
  return null
}

export function pricePerBase(price: number, amount?: number, unit?: string) {
  const b = toBase(amount, unit)
  return b ? { value: price / b.qty, base: b.base } : null
}

const refIndex = new Map<string, RefPrice>()
for (const r of REFERENCE_PRICES) {
  refIndex.set(r.key, r)
  for (const a of r.aliases) refIndex.set(a, r)
}

export function findRefPrice(name: string): RefPrice | undefined {
  const n = normalizeName(name)
  const direct = refIndex.get(name.toLowerCase().trim()) ?? refIndex.get(n)
  if (direct) return direct
  let best: RefPrice | undefined
  let len = 0
  for (const [k, r] of refIndex) if (k.length > len && k.length >= 4 && n.includes(k)) (best = r), (len = k.length)
  return best
}

/** Median des eigenen Grundpreises aus der Bon-Historie (gleiche Basis-Einheit). */
async function ownMedian(name: string, base: BaseUnit): Promise<number | undefined> {
  const pts = await db.prices.where('name').equals(normalizeName(name)).toArray()
  const vals = pts
    .map((p) => pricePerBase(p.price, p.amount, p.unit))
    .filter((x): x is { value: number; base: BaseUnit } => !!x && x.base === base)
    .map((x) => x.value)
    .sort((a, b) => a - b)
  if (vals.length < 2) return undefined
  return vals[Math.floor(vals.length / 2)]
}

export interface DealRating {
  pricePerBase?: number
  base?: BaseUnit
  refNormal?: number
  refSource?: 'bon' | 'tabelle'
  discountPct?: number
  score: number
}

export async function rateDeal(d: { name: string; price: number; amount?: number; unit?: string; cookable?: boolean; unlocks?: number }): Promise<DealRating> {
  if (d.cookable === false) return { score: 0 }
  const ppb = pricePerBase(d.price, d.amount, d.unit)
  if (!ppb) return { score: 0 }
  const ref = findRefPrice(d.name)
  const own = await ownMedian(d.name, ppb.base)
  const refNormal = own ?? (ref && ref.unit === ppb.base ? ref.normal : undefined)
  let score = 0
  let discountPct: number | undefined
  if (refNormal) {
    const discount = 1 - ppb.value / refNormal
    discountPct = Math.round(discount * 100)
    score = Math.max(0, Math.min(8, discount * 20))
    if (ref && ref.unit === ppb.base && ppb.value < ref.discounter) score += 1
  }
  score += Math.min(2, (d.unlocks ?? 0) * 0.5)
  return {
    pricePerBase: Math.round(ppb.value * 100) / 100,
    base: ppb.base,
    refNormal: refNormal ? Math.round(refNormal * 100) / 100 : undefined,
    refSource: own ? 'bon' : refNormal ? 'tabelle' : undefined,
    discountPct,
    score: Math.round(Math.min(10, score) * 2) / 2,
  }
}

export const formatBase = (v: number, base: BaseUnit) => `${v.toFixed(2).replace('.', ',')} €/${base === 'stk' ? 'Stk' : base}`
