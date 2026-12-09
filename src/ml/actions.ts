/** Einfache Einstiegspunkte für die UI: Signale erfassen und Rezepte ranken. */
import { db } from '../db/db'
import type { InteractionType, PreferenceBubble } from '../types'
import { enqueueEmbedding } from './embeddings'
import type { SwipeDish } from './swipeDeck'
import { banditOrder, buildTasteModel, matchScores } from './taste'

/** Cold-Start-Swipe: speichert die Entscheidung und lässt die Karte einbetten. */
export async function recordSwipe(dish: SwipeDish, liked: boolean) {
  const id = Number(await db.interactions.add({ recipeTitle: dish.title, type: liked ? 'swipe_ja' : 'swipe_nein', at: Date.now() }))
  await enqueueEmbedding('swipe', id, `${dish.title}. ${dish.description}. Küche: ${dish.cuisine}, Kategorie: ${dish.category}`)
}

/** Generische Interaktion zu einem gespeicherten Rezept (like, gespeichert, skip …). */
export async function recordInteraction(recipeId: number, type: InteractionType) {
  const r = await db.recipes.get(recipeId)
  if (!r) return
  await db.interactions.add({ recipeId, recipeTitle: r.title, type, at: Date.now(), guest: r.guest })
}

/** Vorlieben-Bubble anlegen (oder Gewicht/Typ aktualisieren) und einbetten lassen. */
export async function upsertBubble(label: string, kind: PreferenceBubble['kind'], locked = false) {
  const clean = label.trim()
  if (!clean) return
  const existing = await db.preferences.where('label').equals(clean).first()
  if (existing) {
    await db.preferences.update(existing.id!, { kind, locked })
    return
  }
  const id = Number(await db.preferences.add({ label: clean, kind, locked, weight: 1 }))
  await enqueueEmbedding('preference', id, kind === 'mag' ? `Ich mag ${clean}` : `Ich mag kein ${clean}`)
}

export async function deleteBubble(id: number) {
  await db.transaction('rw', db.preferences, db.embeddings, async () => {
    await db.preferences.delete(id)
    await db.embeddings.where('[refType+refId]').equals(['preference', id]).delete()
  })
}

export interface Ranking {
  scores: Map<number, number>
  order: number[]
  exploreId?: number
  ready: boolean // false = noch kein Geschmacksprofil / Vektoren fehlen
}

/** Rankt gespeicherte Rezepte nach Geschmack (80 % Favoriten / 20 % Exploration). */
export async function rankRecipes(recipeIds: number[]): Promise<Ranking> {
  const taste = await buildTasteModel()
  if (!taste || !taste.vector.length) return { scores: new Map(), order: recipeIds, ready: false }
  const scores = matchScores(taste, recipeIds)
  const { order, exploreId } = banditOrder(recipeIds.map((id) => ({ id })), scores)
  return { scores, order: order.map((o) => o.id), exploreId, ready: scores.size > 0 }
}
