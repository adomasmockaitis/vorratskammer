import { db } from '../db/db'
import type { Macros, Nutrition100, Recipe, RecipeIngredient } from '../types'
import { EMPTY_MACROS } from '../types'
import { FOOD_TABLE, type FoodEntry } from './nutritionTable'

/** Normalisiert Zutatennamen für Lookups ("2 rote Zwiebeln, gewürfelt" → "rote zwiebeln"). */
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/,.*$/, '')
    .replace(/[0-9.,/]+\s*(g|kg|ml|l|el|tl|stk|stück)?\b/g, ' ')
    .replace(/\b(frisch(e|er|es)?|bio|tk|gehackt(e|er)?|gewürfelt(e|er)?|klein|groß(e|er)?)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const index = new Map<string, FoodEntry>()
for (const f of FOOD_TABLE) {
  index.set(f.key, f)
  for (const a of f.aliases) index.set(a, f)
}

/** Findet den besten Eintrag der lokalen Tabelle (exakt → enthält → Wortweise). */
export function findFood(name: string): FoodEntry | undefined {
  // 1. fast roher Name ("Gehackte Tomaten" darf nicht zu "Tomaten" werden)
  const raw = name.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/,.*$/, '').replace(/\s+/g, ' ').trim()
  const rawHit = index.get(raw)
  if (rawHit) return rawHit
  const n = normalizeName(name)
  if (!n) return undefined
  const exact = index.get(n)
  if (exact) return exact
  // längster Schlüssel, der im Namen vorkommt ("hähnchenbrustfilet" → "hähnchenbrust")
  let best: FoodEntry | undefined
  let bestLen = 0
  for (const [k, f] of index) {
    if (k.length > bestLen && k.length >= 3 && n.includes(k)) {
      best = f
      bestLen = k.length
    }
  }
  if (best) return best
  for (const word of n.split(' ').reverse()) {
    const hit = index.get(word)
    if (hit) return hit
  }
  return undefined
}

export function isStapleName(name: string) {
  return !!findFood(name)?.staple
}

/** Nährwerte pro 100 g: OpenFoodFacts/KI-Cache vor lokaler Tabelle. */
export async function lookupPer100(name: string): Promise<{ per100: Nutrition100; source: string } | undefined> {
  const key = normalizeName(name)
  const cached = await db.nutritionCache.get(key)
  if (cached) return { per100: cached.per100, source: cached.source }
  const f = findFood(name)
  if (f) return { per100: f.per100, source: 'tabelle' }
  return undefined
}

export function scaleNutrition(per100: Nutrition100, grams: number): Macros {
  const f = grams / 100
  return {
    kcal: per100.kcal * f,
    protein: per100.protein * f,
    carbs: per100.carbs * f,
    fat: per100.fat * f,
    fiber: per100.fiber * f,
  }
}

export function addMacros(a: Macros, b: Macros): Macros {
  return {
    kcal: a.kcal + b.kcal,
    protein: a.protein + b.protein,
    carbs: a.carbs + b.carbs,
    fat: a.fat + b.fat,
    fiber: a.fiber + b.fiber,
  }
}

export function multiplyMacros(m: Macros, f: number): Macros {
  return { kcal: m.kcal * f, protein: m.protein * f, carbs: m.carbs * f, fat: m.fat * f, fiber: m.fiber * f }
}

export function roundMacros(m: Macros): Macros {
  return {
    kcal: Math.round(m.kcal),
    protein: Math.round(m.protein * 10) / 10,
    carbs: Math.round(m.carbs * 10) / 10,
    fat: Math.round(m.fat * 10) / 10,
    fiber: Math.round(m.fiber * 10) / 10,
  }
}

/** Deterministische Makros einer Zutat. Fallback: KI-Schätzung. */
export async function ingredientMacros(ing: RecipeIngredient): Promise<{ macros: Macros; source: string }> {
  const hit = await lookupPer100(ing.name)
  if (hit) return { macros: scaleNutrition(hit.per100, ing.grams), source: hit.source }
  if (ing.aiMacros) return { macros: ing.aiMacros, source: 'ki' }
  return { macros: EMPTY_MACROS, source: 'unbekannt' }
}

/** Makros pro Portion für ein Rezept (gesamt / basePortions). */
export async function computeRecipeMacros(recipe: Pick<Recipe, 'ingredients' | 'basePortions'>): Promise<Macros> {
  let total = EMPTY_MACROS
  for (const ing of recipe.ingredients) total = addMacros(total, (await ingredientMacros(ing)).macros)
  return roundMacros(multiplyMacros(total, 1 / Math.max(1, recipe.basePortions)))
}

/** Preis pro Portion aus der Bon-Historie (letzter bekannter Preis/Menge). */
export async function computePricePerPortion(recipe: Pick<Recipe, 'ingredients' | 'basePortions'>): Promise<number | undefined> {
  let total = 0
  let known = 0
  for (const ing of recipe.ingredients) {
    if (ing.isStaple) continue
    const key = normalizeName(ing.name)
    const points = await db.prices.where('name').equals(key).reverse().sortBy('date')
    const p = points.find((x) => x.amount && x.price)
    if (p && p.amount) {
      const grams = p.unit === 'kg' || p.unit === 'l' ? p.amount * 1000 : p.amount
      total += (p.price / grams) * ing.grams
      known++
    }
  }
  if (!known) return undefined
  return Math.round((total / Math.max(1, recipe.basePortions)) * 100) / 100
}
