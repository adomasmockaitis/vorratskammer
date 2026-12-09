/**
 * Embeddings + Async-Queue.
 * Jeder Embedding-Wunsch landet zuerst in `embeddingQueue`. `processQueue()` arbeitet sie ab
 * (beim App-Start und kurz nach neuen Jobs). Fällt die API aus, bleiben Jobs liegen und werden
 * beim nächsten Durchlauf still nachgeholt.
 */
import { db } from '../db/db'
import { embed, AiKeyError, AiExhaustedError, type Part } from '../ai/aiRouter'
import { getApiKey } from '../ai/apiKey'
import { toInlinePart } from '../lib/image'
import type { EmbeddingRow, Recipe } from '../types'

const MAX_ATTEMPTS = 8

export function recipeEmbeddingText(r: Pick<Recipe, 'title' | 'subtitle' | 'cuisine' | 'category' | 'ingredients' | 'tags' | 'timeMinutes'>) {
  const ings = r.ingredients
    .filter((i) => !i.isStaple)
    .map((i) => i.name)
    .join(', ')
  return [
    r.title,
    r.subtitle,
    `Küche: ${r.cuisine ?? '-'}, Kategorie: ${r.category}`,
    `Zutaten: ${ings}`,
    r.tags?.length ? `Merkmale: ${r.tags.join(', ')}` : '',
    `${r.timeMinutes} Minuten`,
  ]
    .filter(Boolean)
    .join('. ')
}

/** Legt einen Job an, falls für (refType, refId) noch kein Vektor existiert. */
export async function enqueueEmbedding(refType: EmbeddingRow['refType'], refId: number, text: string, photoId?: number) {
  const existing = await db.embeddings.where('[refType+refId]').equals([refType, refId]).first()
  if (existing && !photoId) return
  await db.embeddingQueue.add({ refType, refId, text, photoId, attempts: 0, createdAt: Date.now() })
  scheduleProcessing()
}

export async function enqueueRecipe(recipe: Recipe & { id: number }, photoId?: number) {
  await enqueueEmbedding('recipe', recipe.id, recipeEmbeddingText(recipe), photoId)
}

let timer: ReturnType<typeof setTimeout> | null = null
let running = false

export function scheduleProcessing(delayMs = 1500) {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => void processQueue(), delayMs)
}

/** Arbeitet die Queue ab. Stoppt beim ersten Ausfall (Rate-Limit), damit nichts verbrannt wird. */
export async function processQueue(maxJobs = 25): Promise<number> {
  if (running || !getApiKey() || !navigator.onLine) return 0
  running = true
  let done = 0
  try {
    const jobs = await db.embeddingQueue.orderBy('createdAt').limit(maxJobs).toArray()
    for (const job of jobs) {
      try {
        let result: { vector: number[]; model: string }
        const photo = job.photoId ? await db.photos.get(job.photoId) : undefined
        if (photo) {
          const parts: Part[] = [{ text: job.text }, await toInlinePart(photo.blob)]
          // multimodal zuerst; wenn das nicht geht, reicht der Text
          result = await embed(job.text, parts).catch(() => embed(job.text))
        } else {
          result = await embed(job.text)
        }
        await db.transaction('rw', db.embeddings, db.embeddingQueue, async () => {
          await db.embeddings.where('[refType+refId]').equals([job.refType, job.refId]).delete()
          await db.embeddings.add({
            refType: job.refType,
            refId: job.refId,
            model: result.model,
            vector: result.vector,
            createdAt: Date.now(),
          })
          await db.embeddingQueue.delete(job.id!)
        })
        done++
      } catch (e) {
        if (e instanceof AiKeyError) break
        if (job.attempts + 1 >= MAX_ATTEMPTS) await db.embeddingQueue.delete(job.id!)
        else await db.embeddingQueue.update(job.id!, { attempts: job.attempts + 1 })
        if (e instanceof AiExhaustedError) break
      }
    }
  } finally {
    running = false
  }
  return done
}

/**
 * Vektoren verschiedener Modelle liegen in verschiedenen Räumen und dürfen nie gemischt werden.
 * Aktiv ist das Modell mit den meisten Vektoren (normalerweise gemini-embedding-2).
 */
export async function activeEmbeddingModel(): Promise<string | undefined> {
  const counts = new Map<string, number>()
  await db.embeddings.each((r) => counts.set(r.model, (counts.get(r.model) ?? 0) + 1))
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
}

/** Alle Vektoren eines Typs (nur aktives Modell) als Map refId → Vektor. */
export async function vectorsByRef(refType: EmbeddingRow['refType'], model?: string): Promise<Map<number, number[]>> {
  const m = model ?? (await activeEmbeddingModel())
  const rows = await db.embeddings.where('[refType+refId]').between([refType, -Infinity], [refType, Infinity]).toArray()
  const out = new Map<number, number[]>()
  for (const r of rows.sort((a, b) => a.createdAt - b.createdAt)) if (r.model === m) out.set(r.refId, r.vector)
  return out
}

/** Holt fehlende Vektoren nach (z. B. für Rezepte aus Phase 1 oder nach einem Backup-Import). */
export async function backfillEmbeddings() {
  const model = await activeEmbeddingModel()
  const [have, queued, recipes, interactions] = await Promise.all([
    model ? vectorsByRef('recipe', model) : Promise.resolve(new Map<number, number[]>()),
    db.embeddingQueue.toArray(),
    db.recipes.toArray(),
    db.interactions.toArray(),
  ])
  const pending = new Set(queued.filter((q) => q.refType === 'recipe').map((q) => q.refId))
  const relevant = new Set(interactions.map((i) => i.recipeId).filter((x): x is number => x != null))
  for (const r of recipes) {
    if (r.id == null || have.has(r.id) || pending.has(r.id)) continue
    if (r.status === 'vorschlag' && !relevant.has(r.id) && Date.now() - r.createdAt > 14 * 86_400_000) continue
    await db.embeddingQueue.add({ refType: 'recipe', refId: r.id, text: recipeEmbeddingText(r), attempts: 0, createdAt: Date.now() })
  }
}
