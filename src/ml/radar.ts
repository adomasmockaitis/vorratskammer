/**
 * Geschmacks-Radar: transparente, deterministische Merkmale statt Blackbox.
 * Wert je Achse = Decay-gewichteter Anteil positiver Interaktionen mit diesem Merkmal (0–100),
 * negative Interaktionen (skip, swipe nein) ziehen ab.
 */
import { db } from '../db/db'
import type { Recipe } from '../types'
import { RADAR_AXES, SWIPE_DECK, type RadarAxis } from './swipeDeck'
import { INTERACTION_WEIGHT, decay } from './taste'

const has = (r: Recipe, re: RegExp) => re.test([r.title, r.subtitle, ...r.tags, ...r.ingredients.map((i) => i.name)].join(' ').toLowerCase())

export function recipeAxes(r: Recipe): RadarAxis[] {
  const out: RadarAxis[] = []
  const m = r.macrosPerPortion
  if (r.timeMinutes <= 20) out.push('schnell')
  if (m && (m.protein >= 30 || (m.kcal > 0 && (m.protein * 4) / m.kcal >= 0.28))) out.push('protein')
  if (has(r, /parmesan|käse|speck|pilz|champignon|soja|miso|tomatenmark|bacon|umami|herzhaft|röst/)) out.push('herzhaft')
  if (has(r, /chili|sriracha|jalape|scharf|harissa|cayenne|gochujang|sambal/) || r.category === 'mexikanisch') out.push('scharf')
  if (has(r, /sahne|cremig|kokosmilch|frischkäse|schmand|crème|mascarpone|mozzarella|butter/)) out.push('cremig')
  if (r.dishes <= 1 || r.category === 'onepot') out.push('onepot')
  if (r.category === 'salat' || r.category === 'bowl' || (m && m.kcal < 450) || has(r, /frisch|zitrone|limette|gurke|salat/)) out.push('frisch')
  return out
}

export type RadarValues = Record<RadarAxis, number>

export async function computeRadar(now = Date.now()): Promise<{ values: RadarValues; signals: number }> {
  const [its, recipes] = await Promise.all([db.interactions.toArray(), db.recipes.toArray()])
  const byId = new Map(recipes.map((r) => [r.id!, r]))
  const deck = new Map(SWIPE_DECK.map((d) => [d.title, d]))
  const pos: Record<RadarAxis, number> = { schnell: 0, protein: 0, herzhaft: 0, scharf: 0, cremig: 0, onepot: 0, frisch: 0 }
  let total = 0
  let signals = 0
  for (const it of its) {
    if (it.guest) continue
    const axes = it.recipeId != null && byId.get(it.recipeId) ? recipeAxes(byId.get(it.recipeId)!) : deck.get(it.recipeTitle)?.axes
    if (!axes) continue
    const w = INTERACTION_WEIGHT[it.type] * decay(now - it.at)
    total += Math.abs(w)
    signals++
    for (const a of axes) pos[a] += w
  }
  const values = Object.fromEntries(
    RADAR_AXES.map(({ id }) => [id, total ? Math.max(0, Math.min(100, Math.round(20 + (pos[id] / total) * 160))) : 0]),
  ) as RadarValues
  return { values, signals }
}
