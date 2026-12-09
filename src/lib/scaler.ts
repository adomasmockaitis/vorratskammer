import type { RecipeIngredient } from '../types'
import { findFood } from './nutrition'
import { HOUSEHOLD_ML } from './nutritionTable'

/**
 * Utensilien-smarter Portionsskalierer.
 *  - Linear für Hauptzutaten.
 *  - Gedämpft für Salz, Gewürze, Chili, Bratöl: Faktor = 1 + (n-1) * 0.6 (bzw. n^0.75 beim Runterskalieren).
 *  - Ohne Waage/Messbecher → Haushaltsmaße (Tasse, EL, TL, Stück).
 */

// Achtung: "Paprika" allein ist Gemüse → nur Paprika-Pulver/-Gewürz dämpfen; "Chili" allein (Schote) ebenso gedämpft.
const DAMPED = /salz|pfeffer|chili|cayenne|paprika(pulver| edelsüß| geräuchert| rosenscharf| scharf)|kreuzkümmel|curry|zimt|muskat|oregano|thymian|rosmarin|gewürz|öl\b|bratöl|olivenöl|rapsöl|sesamöl|knoblauch|ingwer|sojasauce|brühe|essig|zucker/i

export function isDamped(ing: RecipeIngredient) {
  if (ing.scaling) return ing.scaling === 'gedaempft'
  return DAMPED.test(ing.name) || !!ing.isStaple
}

export function scaleFactor(base: number, target: number, damped: boolean) {
  const lin = target / Math.max(1, base)
  if (!damped || lin === 1) return lin
  return lin > 1 ? 1 + (lin - 1) * 0.6 : Math.pow(lin, 0.75)
}

export interface ScaledIngredient extends RecipeIngredient {
  scaledGrams: number
  label: string // menschenlesbare Menge, z. B. "2 EL" oder "250 g"
}

export interface Tools {
  waage: boolean
  messbecher: boolean
  messloeffel: boolean
}

export function toolsFromProfile(measuringTools: string[]): Tools {
  return {
    waage: measuringTools.includes('waage'),
    messbecher: measuringTools.includes('messbecher'),
    messloeffel: measuringTools.includes('messloeffel'),
  }
}

const fmt = (n: number) => {
  if (n >= 10) return String(Math.round(n))
  const r = Math.round(n * 4) / 4
  const whole = Math.floor(r)
  const frac = r - whole
  const f = frac === 0.25 ? '¼' : frac === 0.5 ? '½' : frac === 0.75 ? '¾' : ''
  if (!whole && !f) return '¼'
  return `${whole || ''}${f}`.trim() || '0'
}

const roundGrams = (g: number) => (g < 20 ? Math.round(g) : g < 200 ? Math.round(g / 5) * 5 : Math.round(g / 10) * 10)

/** Wandelt Gramm in die beste verfügbare Mengenangabe um. */
export function householdLabel(name: string, grams: number, tools: Tools): string {
  const food = findFood(name)
  if (grams <= 1.2 && /salz|pfeffer|muskat|zimt|chili/i.test(name)) return grams <= 0.6 ? '1 Prise' : '2 Prisen'

  // Stückware (Ei, Zwiebel, Knoblauchzehe …) – nicht für Fleisch/Fisch, das wird nach Gewicht gekauft
  const countable = food?.pieceGrams && food.pieceGrams <= 170 && !/fleisch|hähnchen|hack|lachs|fisch|filet|steak/i.test(food.key)
  if (food?.pieceGrams && countable && grams >= food.pieceGrams * 0.4) {
    const pcs = grams / food.pieceGrams
    const unit = food.key === 'knoblauch' ? (pcs > 1.25 ? 'Zehen' : 'Zehe') : 'Stk'
    return `${fmt(pcs)} ${unit}`
  }
  if (tools.waage && grams >= 15) return `${roundGrams(grams)} g`

  // Feste Lebensmittel ohne Dichte (Käse, Fleisch, Gemüse …) sind in Gramm abgepackt → Gramm angeben
  if (!food?.densityGPerMl && !food?.staple && grams >= 15) return `${roundGrams(grams)} g`

  const density = food?.densityGPerMl ?? 1
  const ml = grams / density
  if (ml < HOUSEHOLD_ML.el * 0.9) return `${fmt(ml / HOUSEHOLD_ML.tl)} TL`
  if (ml < HOUSEHOLD_ML.el * 4) return `${fmt(ml / HOUSEHOLD_ML.el)} EL`
  if (tools.messbecher) return `${Math.round(ml / 10) * 10} ml`
  if (ml < HOUSEHOLD_ML.tasse * 0.4) return `${fmt(ml / HOUSEHOLD_ML.el)} EL`
  return `${fmt(ml / HOUSEHOLD_ML.tasse)} Tasse${ml / HOUSEHOLD_ML.tasse > 1.1 ? 'n' : ''}`
}

export function scaleIngredients(
  ingredients: RecipeIngredient[],
  basePortions: number,
  targetPortions: number,
  tools: Tools,
): ScaledIngredient[] {
  return ingredients.map((ing) => {
    const f = scaleFactor(basePortions, targetPortions, isDamped(ing))
    const scaledGrams = ing.grams * f
    return { ...ing, scaledGrams, label: householdLabel(ing.name, scaledGrams, tools) }
  })
}
