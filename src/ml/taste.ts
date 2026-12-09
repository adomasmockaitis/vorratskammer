/**
 * Lokales Geschmacksmodell.
 *  - Jede Interaktion (gekocht, like, gespeichert, swipe, skip) hat ein Gewicht.
 *  - Time Decay: Halbwertszeit 45 Tage – jüngere Interaktionen zählen stärker.
 *  - Bubbles ("mag"/"mag nicht") wirken ohne Decay.
 *  - Gäste-Modus-Interaktionen zählen nie.
 *  - Score = Cosinus(Rezept, Geschmacksvektor) → als Perzentil gegen alle bekannten Rezepte (0–100 %).
 *  - Multi-Armed Bandit: ~80 % Favoriten, ~20 % Exploration beim Sortieren.
 */
import { db } from '../db/db'
import type { InteractionType, Recipe } from '../types'
import { activeEmbeddingModel, vectorsByRef } from './embeddings'
import { add, cosine, normalize, scale, zeros } from './vec'

export const INTERACTION_WEIGHT: Record<InteractionType, number> = {
  gekocht: 1.0,
  like: 0.8,
  swipe_ja: 0.7,
  gespeichert: 0.6,
  skip: -0.5,
  swipe_nein: -0.6,
}

const HALF_LIFE_DAYS = 45
export const decay = (ageMs: number) => Math.pow(0.5, ageMs / (HALF_LIFE_DAYS * 86_400_000))

export interface TasteModel {
  model: string
  vector: number[] // normalisiert; leer = noch kein Profil
  signals: number // Anzahl genutzter Signale
  recipeVectors: Map<number, number[]>
}

/** Berechnet den aktuellen Geschmacksvektor. */
export async function buildTasteModel(now = Date.now()): Promise<TasteModel | null> {
  const model = await activeEmbeddingModel()
  if (!model) return null
  const [recipeVecs, swipeVecs, prefVecs, interactions, prefs] = await Promise.all([
    vectorsByRef('recipe', model),
    vectorsByRef('swipe', model),
    vectorsByRef('preference', model),
    db.interactions.toArray(),
    db.preferences.toArray(),
  ])
  const dim = [...recipeVecs.values(), ...swipeVecs.values(), ...prefVecs.values()][0]?.length
  if (!dim) return null

  let acc = zeros(dim)
  let signals = 0
  for (const it of interactions) {
    if (it.guest) continue
    const v = it.type.startsWith('swipe') ? swipeVecs.get(it.id!) : it.recipeId != null ? recipeVecs.get(it.recipeId) : undefined
    if (!v) continue
    acc = add(acc, scale(normalize(v), INTERACTION_WEIGHT[it.type] * decay(now - it.at)))
    signals++
  }
  for (const p of prefs) {
    const v = prefVecs.get(p.id!)
    if (!v) continue
    acc = add(acc, scale(normalize(v), (p.kind === 'mag' ? 1 : -1) * (p.weight || 1)))
    signals++
  }
  if (!signals) return { model, vector: [], signals: 0, recipeVectors: recipeVecs }
  return { model, vector: normalize(acc), signals, recipeVectors: recipeVecs }
}

/** Match-Scores (0–100) für Rezepte mit Vektor: Perzentil des Cosinus gegen alle bekannten Rezepte. */
export function matchScores(taste: TasteModel, recipeIds: number[]): Map<number, number> {
  const out = new Map<number, number>()
  if (!taste.vector.length) return out
  const all = [...taste.recipeVectors.values()].map((v) => cosine(v, taste.vector)).sort((a, b) => a - b)
  for (const id of recipeIds) {
    const v = taste.recipeVectors.get(id)
    if (!v) continue
    const c = cosine(v, taste.vector)
    // Perzentil, leicht gestreckt, damit 50–99 % aussagekräftig wirken
    let below = 0
    for (const x of all) if (x < c) below++
    const pct = all.length > 1 ? below / (all.length - 1) : 0.5
    out.set(id, Math.round(35 + pct * 64))
  }
  return out
}

/** Sperren: gesperrte "mag nicht"-Bubbles filtern Rezepte hart raus (Titel oder Zutat enthält das Wort). */
export async function isBlocked(recipe: Pick<Recipe, 'title' | 'ingredients'>): Promise<string | null> {
  const locked = await db.preferences.where('kind').equals('mag_nicht').filter((p) => p.locked).toArray()
  const hay = [recipe.title, ...recipe.ingredients.map((i) => i.name)].join(' ').toLowerCase()
  return locked.find((p) => hay.includes(p.label.toLowerCase()))?.label ?? null
}

/**
 * Bandit-Sortierung (epsilon-greedy, ε = 0.2): meistens nach Score, mit 20 % Chance rückt
 * ein unbekannteres Rezept nach vorne (Platz 2) und wird als "Entdecken" markiert.
 */
export function banditOrder<T extends { id: number }>(items: T[], scores: Map<number, number>, rand = Math.random): { order: T[]; exploreId?: number } {
  const sorted = [...items].sort((a, b) => (scores.get(b.id) ?? 50) - (scores.get(a.id) ?? 50))
  if (sorted.length < 3 || rand() > 0.2) return { order: sorted }
  const pool = sorted.slice(2)
  const pick = pool[Math.floor(rand() * pool.length)]
  const order = sorted.filter((x) => x !== pick)
  order.splice(1, 0, pick)
  return { order, exploreId: pick.id }
}

/** Top-Likes/Dislikes als Text für den Rezept-Prompt (gelernte Vorlieben). */
export async function learnedPromptHints(limit = 6): Promise<{ likes: string[]; dislikes: string[] }> {
  const now = Date.now()
  const its = (await db.interactions.toArray()).filter((i) => !i.guest)
  const byTitle = new Map<string, number>()
  for (const it of its) byTitle.set(it.recipeTitle, (byTitle.get(it.recipeTitle) ?? 0) + INTERACTION_WEIGHT[it.type] * decay(now - it.at))
  const ranked = [...byTitle.entries()].sort((a, b) => b[1] - a[1])
  return {
    likes: ranked.filter(([, w]) => w > 0.3).slice(0, limit).map(([t]) => t),
    dislikes: ranked.filter(([, w]) => w < -0.3).slice(-limit).map(([t]) => t),
  }
}
