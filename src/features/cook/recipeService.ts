import { APPLIANCES, MEASURING_TOOLS } from '../../app/constants'
import { DEFAULT_PROFILE } from '../../app/useProfile'
import { generateRecipes, type RawRecipe, type RecipeContext } from '../../ai/tasks'
import { db } from '../../db/db'
import { DAY_MS, daysUntil, todayISO } from '../../lib/dates'
import { compressImage } from '../../lib/image'
import { cachedWeather, weatherContext } from '../../lib/weather'
import { enqueueRecipe } from '../../ml/embeddings'
import { learnedPromptHints } from '../../ml/taste'
import {
  addMacros,
  computePricePerPortion,
  computeRecipeMacros,
  findFood,
  multiplyMacros,
  normalizeName,
  roundMacros,
} from '../../lib/nutrition'
import type { ScaledIngredient } from '../../lib/scaler'
import {
  EMPTY_MACROS,
  type MealSlot,
  type Nutrition100,
  type PantryItem,
  type Recipe,
  type RecipeIngredient,
  type StockLevel,
} from '../../types'

export interface CookSettings {
  mode: 'vorrat' | 'craving'
  craving?: string
  energy: 1 | 2 | 3
  maxMinutes: number
  maxDishes: number
  portions: number
  cravingChips: string[]
  guest?: boolean
  weather?: string
}

export type DeductionChoice = StockLevel | 'aufgebraucht'

export interface PantryDeduction {
  id: number
  level: DeductionChoice
}

export interface MarkEatenOptions {
  portions: number
  slot: MealSlot
  photo?: Blob
  deductions: PantryDeduction[]
}

const APPLIANCE_LABELS: Record<string, string> = Object.fromEntries(APPLIANCES.map((a) => [a.id, a.label]))
const TOOL_LABELS: Record<string, string> = Object.fromEntries(MEASURING_TOOLS.map((t) => [t.id, t.label]))

/** Vergleicht zwei Zutatennamen robust (normalisiert, Food-Key oder Wort-/Teilstring-Treffer). */
export function namesMatch(a: string, b: string): boolean {
  const na = normalizeName(a)
  const nb = normalizeName(b)
  if (!na || !nb) return false
  if (na === nb) return true

  const fa = findFood(a)
  const fb = findFood(b)
  if (fa && fb) return fa.key === fb.key

  const wordsA = na.split(' ').filter((w) => w.length >= 3)
  const wordsB = nb.split(' ').filter((w) => w.length >= 3)
  if (wordsA.some((wa) => wordsB.includes(wa))) return true

  return (na.length >= 4 && nb.includes(na)) || (nb.length >= 4 && na.includes(nb))
}

/** Berechnet lokal, ob eine Zutat über Vorrat oder Gewürzregal abgedeckt ist. */
export function isIngredientAvailable(
  ing: Pick<RecipeIngredient, 'name' | 'inPantry' | 'isStaple'>,
  pantryNames: string[],
  shelfNames: string[],
): boolean {
  if (pantryNames.some((p) => namesMatch(ing.name, p))) return true
  if (shelfNames.some((s) => namesMatch(ing.name, s))) return true
  return Boolean(ing.inPantry && ing.isStaple)
}

/** Liefert deduplizierte Vorrats-Einträge, die zu Nicht-Staple-Zutaten des Rezepts passen. */
export function findMatchingPantryItems(ingredients: RecipeIngredient[], pantry: PantryItem[]): PantryItem[] {
  const mainIngredients = ingredients.filter((i) => !i.isStaple)
  const seen = new Set<number>()
  const matches: PantryItem[] = []
  for (const item of pantry) {
    if (item.id == null || seen.has(item.id)) continue
    if (mainIngredients.some((ing) => namesMatch(ing.name, item.name))) {
      seen.add(item.id)
      matches.push(item)
    }
  }
  return matches
}

/** Baut den KI-Kontext aus aktuellem Profil, Vorrat, Regal, Präferenzen und Tagesmakros. */
export async function buildContext(settings: CookSettings): Promise<RecipeContext> {
  const [profileRow, pantryRows, shelfRows, prefRows] = await Promise.all([
    db.profile.get('me'),
    db.pantry.toArray(),
    db.shelf.toArray(),
    db.preferences.toArray(),
  ])
  const profile = profileRow ?? DEFAULT_PROFILE

  const now = Date.now()
  const pantry = pantryRows
    .map((p) => ({
      name: p.name,
      level: p.level,
      expiresInDays: p.expiresAt != null ? daysUntil(p.expiresAt, now) : undefined,
    }))
    .sort((a, b) => (a.expiresInDays ?? 9999) - (b.expiresInDays ?? 9999))

  const shelf = shelfRows.filter((s) => s.status !== 'leer').map((s) => s.name)
  const appliances = (profile.appliances ?? []).map((id) => APPLIANCE_LABELS[id] ?? id)
  const measuringTools = (profile.measuringTools ?? []).map((id) => TOOL_LABELS[id] ?? id)

  const dislikes = Array.from(
    new Set([
      ...(profile.dislikes ?? []),
      ...prefRows.filter((p) => p.kind === 'mag_nicht').map((p) => p.label),
    ]),
  )

  const learned = settings.guest ? { likes: [], dislikes: [] } : await learnedPromptHints()
  const likesList = !settings.guest
    ? [...prefRows.filter((p) => p.kind === 'mag').map((p) => p.label), ...learned.likes.map((t) => `Gerichte wie „${t}“`)]
    : []
  for (const t of learned.dislikes) dislikes.push(`Gerichte wie „${t}“`)
  const w = cachedWeather()

  let remainingMacros: RecipeContext['remainingMacros']
  if (profile.trackingEnabled && profile.macroGoals) {
    const todaysMeals = await db.meals.where('date').equals(todayISO()).toArray()
    const eaten = todaysMeals.reduce((acc, m) => addMacros(acc, m.macros), EMPTY_MACROS)
    remainingMacros = {
      kcal: Math.max(250, Math.round(profile.macroGoals.kcal - eaten.kcal)),
      protein: Math.max(15, Math.round(profile.macroGoals.protein - eaten.protein)),
      carbs: Math.max(10, Math.round(profile.macroGoals.carbs - eaten.carbs)),
      fat: Math.max(5, Math.round(profile.macroGoals.fat - eaten.fat)),
      fiber: Math.max(3, Math.round(profile.macroGoals.fiber - eaten.fiber)),
    }
  }

  return {
    mode: settings.mode,
    craving: settings.mode === 'craving' ? settings.craving?.trim() || undefined : undefined,
    pantry,
    shelf,
    appliances,
    measuringTools,
    diet: profile.diet ?? [],
    dislikes,
    likes: likesList.length ? likesList : undefined,
    energy: settings.energy,
    maxMinutes: settings.maxMinutes,
    maxDishes: settings.maxDishes,
    cravingChips: settings.cravingChips,
    portions: settings.portions,
    remainingMacros,
    weather: settings.weather ?? (w ? weatherContext(w) : undefined),
    guest: settings.guest,
  }
}

/** Generiert Rezepte über einen einzigen KI-Request, berechnet Makros/Preise/Vorrat lokal und speichert sie. */
export async function generateAndStore(
  ctx: RecipeContext,
  signal?: AbortSignal,
): Promise<{ ids: number[]; model: string }> {
  const { recipes, model } = await generateRecipes(ctx, signal)
  const ids = await storeRawRecipes(recipes, { mode: ctx.mode, model, guest: ctx.guest })
  return { ids, model }
}

/**
 * Speichert KI-Rezepte (Generator, Import, Zutaten-Kette): Vorrat lokal abgleichen,
 * Makros + Preis/Portion deterministisch berechnen, Embedding einreihen.
 */
export async function storeRawRecipes(
  recipes: RawRecipe[],
  meta: { mode: Recipe['mode']; model?: string; guest?: boolean; status?: Recipe['status']; extra?: (r: RawRecipe, i: number) => Partial<Recipe> },
): Promise<number[]> {
  const [pantryRows, shelfRows] = await Promise.all([db.pantry.toArray(), db.shelf.toArray()])
  const pantryNames = pantryRows.map((p) => p.name)
  const shelfNames = shelfRows.filter((s) => s.status !== 'leer').map((s) => s.name)
  const now = Date.now()
  const ids: number[] = []
  for (const [i, r] of recipes.entries()) {
    const ingredients: RecipeIngredient[] = r.ingredients.map((ing) => ({
      ...ing,
      inPantry: isIngredientAvailable(ing, pantryNames, shelfNames),
    }))
    const [macrosPerPortion, pricePerPortion] = await Promise.all([
      computeRecipeMacros({ ingredients, basePortions: r.basePortions }),
      computePricePerPortion({ ingredients, basePortions: r.basePortions }),
    ])
    const id = Number(
      await db.recipes.add({
        ...r,
        ingredients,
        macrosPerPortion,
        pricePerPortion,
        mode: meta.mode,
        status: meta.status ?? 'vorschlag',
        createdAt: now,
        model: meta.model,
        guest: meta.guest || undefined,
        ...meta.extra?.(r, i),
      }),
    )
    ids.push(id)
    const stored = await db.recipes.get(id)
    if (stored && !meta.guest) await enqueueRecipe(stored as Recipe & { id: number })
  }
  return ids
}

/** Bucht eine gekochte Mahlzeit ein, speichert optionales Foto und aktualisiert verbrauchte Vorrats-Items. */
export async function markEaten(recipeId: number, opts: MarkEatenOptions): Promise<void> {
  const recipe = await db.recipes.get(recipeId)
  if (!recipe) throw new Error('Rezept nicht gefunden.')

  const now = Date.now()
  let photoId: number | undefined
  if (opts.photo) {
    const compressed = await compressImage(opts.photo)
    photoId = Number(await db.photos.add({ blob: compressed, createdAt: now }))
  }

  const perPortion = recipe.macrosPerPortion ?? (await computeRecipeMacros(recipe))
  const macros = roundMacros(multiplyMacros(perPortion, opts.portions))

  await db.meals.add({
    date: todayISO(),
    slot: opts.slot,
    loggedAt: now,
    title: recipe.title,
    portions: opts.portions,
    macros,
    recipeId,
    photoId,
    source: 'rezept',
    guest: recipe.guest,
  })

  // Gerettete Lebensmittel: Vorrats-Items, die in ≤ 2 Tagen ablaufen und jetzt verbraucht wurden
  const touched = await db.pantry.bulkGet(opts.deductions.map((d) => d.id))
  const rescued = touched.filter((p) => p?.expiresAt != null && daysUntil(p.expiresAt, now) <= 2).length

  await db.interactions.add({
    recipeId,
    recipeTitle: recipe.title,
    type: 'gekocht',
    at: now,
    guest: recipe.guest,
    rescued: rescued || undefined,
  })
  // Teller-Foto fließt (multimodal) ins Rezept-Embedding ein – nicht im Gäste-Modus
  if (photoId && !recipe.guest) await enqueueRecipe(recipe as Recipe & { id: number }, photoId)

  await db.recipes.update(recipeId, { status: 'gekocht' })

  for (const d of opts.deductions) {
    if (d.level === 'aufgebraucht') {
      await db.pantry.delete(d.id)
    } else {
      await db.pantry.update(d.id, { level: d.level })
    }
  }
}

/** Speichert gekochte Reste als 3 Tage haltbare Zutat im Vorrat. */
export async function saveLeftover(recipe: Recipe, portions: number): Promise<number> {
  const now = Date.now()
  const totalGrams = recipe.ingredients.reduce((sum, i) => sum + (Number(i.grams) || 0), 0)
  let nutrition: Nutrition100 | undefined
  if (totalGrams > 0 && recipe.macrosPerPortion) {
    const totalMacros = multiplyMacros(recipe.macrosPerPortion, Math.max(1, recipe.basePortions))
    const factor = 100 / totalGrams
    nutrition = {
      kcal: Math.round(totalMacros.kcal * factor),
      protein: Math.round(totalMacros.protein * factor * 10) / 10,
      carbs: Math.round(totalMacros.carbs * factor * 10) / 10,
      fat: Math.round(totalMacros.fat * factor * 10) / 10,
      fiber: Math.round(totalMacros.fiber * factor * 10) / 10,
    }
  }

  const id = await db.pantry.add({
    name: `Reste: ${recipe.title}`,
    category: 'reste',
    level: 'wenig',
    amount: portions,
    unit: portions === 1 ? 'Portion' : 'Portionen',
    isLeftover: true,
    source: 'rest',
    addedAt: now,
    expiresAt: now + 3 * DAY_MS,
    nutrition,
  })
  return Number(id)
}

/** Fügt fehlende Nicht-Staple-Zutaten auf die Einkaufsliste hinzu. */
export async function addMissingToShopping(recipe: Recipe, scaled?: ScaledIngredient[]): Promise<number> {
  const missing = recipe.ingredients.filter((i) => !i.inPantry && !i.isStaple)
  if (!missing.length) return 0

  const now = Date.now()
  const rows = missing.map((ing) => {
    const match = scaled?.find((s) => s.name === ing.name && s.grams === ing.grams)
    const amount = match?.label || ing.display || (ing.grams > 0 ? `${Math.round(ing.grams)} g` : undefined)
    return {
      name: ing.name,
      amount,
      done: false,
      addedAt: now,
      recipeTitle: recipe.title,
    }
  })

  await db.shopping.bulkAdd(rows)
  return rows.length
}
