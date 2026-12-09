import { db } from '../../db/db'
import { DAY_MS } from '../../lib/dates'
import { findFood, normalizeName } from '../../lib/nutrition'
import type { Nutrition100, PantryCategory, PantryItem, Receipt, ReceiptItem, Timestamp } from '../../types'

export interface ReviewScanItem extends ReceiptItem {
  nutrition?: Nutrition100
  barcode?: string
}

export interface SaveScanMeta {
  source: PantryItem['source']
  receiptSource?: Receipt['source']
  store?: string
  total?: number
}

export interface SaveScanResult {
  savedCount: number
  updatedCount: number
  shelfRestockedCount: number
}

export const SOURCE_LABELS: Record<PantryItem['source'], string> = {
  manuell: 'Manuell',
  foto: 'Foto',
  bon: 'Bon',
  ebon: 'eBon',
  barcode: 'Barcode',
  diktat: 'Diktat',
  rest: 'Rest',
}

export function formatPrice(price?: number): string | null {
  if (price == null || !Number.isFinite(price) || price <= 0) return null
  return `${price.toFixed(2).replace('.', ',')} €`
}

export function expiresAtFromDays(days: number, now = Date.now()): Timestamp {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  return start.getTime() + Math.round(days) * DAY_MS
}

export function timestampToDateInput(ts?: Timestamp): string {
  if (ts == null) return ''
  const d = new Date(ts)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function dateInputToTimestamp(iso: string): Timestamp | undefined {
  if (!iso) return undefined
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!match) return undefined
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, 0, 0, 0)
  return Number.isNaN(d.getTime()) ? undefined : d.getTime()
}

const FOOD_KEY_CATEGORY: Record<string, PantryCategory> = {
  // Gemüse & frische Kräuter
  zwiebel: 'gemuese',
  schalotte: 'gemuese',
  'frühlingszwiebel': 'gemuese',
  knoblauch: 'gemuese',
  tomate: 'gemuese',
  cherrytomate: 'gemuese',
  kartoffel: 'gemuese',
  'süßkartoffel': 'gemuese',
  karotte: 'gemuese',
  paprika: 'gemuese',
  gurke: 'gemuese',
  zucchini: 'gemuese',
  aubergine: 'gemuese',
  brokkoli: 'gemuese',
  blumenkohl: 'gemuese',
  spinat: 'gemuese',
  champignons: 'gemuese',
  lauch: 'gemuese',
  staudensellerie: 'gemuese',
  knollensellerie: 'gemuese',
  'weißkohl': 'gemuese',
  rotkohl: 'gemuese',
  'grünkohl': 'gemuese',
  rosenkohl: 'gemuese',
  'kürbis': 'gemuese',
  erbsen: 'tiefkuehl',
  'grüne bohnen': 'gemuese',
  spargel: 'gemuese',
  radieschen: 'gemuese',
  'rote bete': 'gemuese',
  fenchel: 'gemuese',
  rucola: 'gemuese',
  eisbergsalat: 'gemuese',
  feldsalat: 'gemuese',
  avocado: 'gemuese',
  ingwer: 'gemuese',
  chilischote: 'gemuese',
  oliven: 'konserven',
  petersilie: 'gemuese',
  basilikum: 'gemuese',
  koriander: 'gemuese',
  schnittlauch: 'gemuese',
  dill: 'gemuese',
  rosmarin: 'gemuese',
  thymian: 'gemuese',
  minze: 'gemuese',

  // Obst
  apfel: 'obst',
  banane: 'obst',
  zitrone: 'obst',
  limette: 'obst',
  orange: 'obst',
  birne: 'obst',
  erdbeeren: 'obst',
  heidelbeeren: 'obst',
  himbeeren: 'obst',
  mango: 'obst',
  ananas: 'obst',
  weintrauben: 'obst',
  datteln: 'trocken',
  rosinen: 'backen',

  // Kühlregal
  milch: 'kuehlregal',
  hafermilch: 'kuehlregal',
  sojamilch: 'kuehlregal',
  joghurt: 'kuehlregal',
  skyr: 'kuehlregal',
  quark: 'kuehlregal',
  feta: 'kuehlregal',
  mozzarella: 'kuehlregal',
  gouda: 'kuehlregal',
  parmesan: 'kuehlregal',
  ricotta: 'kuehlregal',
  mascarpone: 'kuehlregal',
  sahne: 'kuehlregal',
  schmand: 'kuehlregal',
  'crème fraîche': 'kuehlregal',
  butter: 'kuehlregal',
  'frischkäse': 'kuehlregal',
  ei: 'kuehlregal',
  tofu: 'kuehlregal',
  tempeh: 'kuehlregal',
  gnocchi: 'kuehlregal',
  pesto: 'kuehlregal',

  // Fleisch & Fisch
  'hähnchenbrust': 'fleisch_fisch',
  putenbrust: 'fleisch_fisch',
  'hackfleisch gemischt': 'fleisch_fisch',
  rinderhack: 'fleisch_fisch',
  rindfleisch: 'fleisch_fisch',
  schweinefilet: 'fleisch_fisch',
  speck: 'fleisch_fisch',
  kochschinken: 'fleisch_fisch',
  chorizo: 'fleisch_fisch',
  lachs: 'fleisch_fisch',
  kabeljau: 'fleisch_fisch',
  garnelen: 'fleisch_fisch',

  // Konserven
  'thunfisch dose': 'konserven',
  kichererbsen: 'konserven',
  kidneybohnen: 'konserven',
  'schwarze bohnen': 'konserven',
  'weiße bohnen': 'konserven',
  'gehackte tomaten': 'konserven',
  tomatenmark: 'konserven',
  passata: 'konserven',
  kokosmilch: 'konserven',
  mais: 'konserven',
  kapern: 'konserven',

  // Trockenware
  'kichererbsen trocken': 'trocken',
  'linsen rot': 'trocken',
  'linsen braun': 'trocken',
  nudeln: 'trocken',
  vollkornnudeln: 'trocken',
  reis: 'trocken',
  'basmati-reis': 'trocken',
  risottoreis: 'trocken',
  couscous: 'trocken',
  bulgur: 'trocken',
  haferflocken: 'trocken',
  quinoa: 'trocken',
  tortilla: 'trocken',
  brot: 'trocken',
  toast: 'trocken',
  paniermehl: 'trocken',
  mandeln: 'backen',
  'walnüsse': 'trocken',
  'haselnüsse': 'backen',
  cashews: 'trocken',
  'erdnüsse': 'trocken',
  erdnussbutter: 'trocken',
  pinienkerne: 'trocken',
  sonnenblumenkerne: 'trocken',
  'kürbiskerne': 'trocken',
  sesam: 'trocken',
  chiasamen: 'trocken',
  leinsamen: 'trocken',
  tahini: 'trocken',
  mayonnaise: 'kuehlregal',

  // Backen
  mehl: 'backen',
  'speisestärke': 'backen',
  backpulver: 'backen',
  zucker: 'backen',
  'dunkle schokolade': 'backen',
  kakaopulver: 'backen',
  vanillezucker: 'backen',

  // Getränke
  wasser: 'getraenke',
}

/**
 * Lokaler Kategorie-Helfer, da FoodEntry in src/lib/nutritionTable.ts kein `category`-Feld führt.
 */
export function guessCategory(name: string): PantryCategory {
  const norm = normalizeName(name)
  if (!norm) return 'sonstiges'

  const food = findFood(name)
  if (food && FOOD_KEY_CATEGORY[food.key]) {
    // Bei Tiefkühl-Erbsen oder TK-Varianten "tk"/"tiefkühl" im Namen bevorzugen
    if (/\b(tk|tiefkühl|tiefgekühlt|gefroren)\b/.test(norm)) return 'tiefkuehl'
    return FOOD_KEY_CATEGORY[food.key]
  }

  if (/\b(tk|tiefkühl|tiefgekühlt|gefroren|eis|pommes)\b/.test(norm)) return 'tiefkuehl'
  if (/\b(rest|reste|übrig|vorgekocht)\b/.test(norm)) return 'reste'
  if (/\b(dose|glas|konserve|passiert|kichererbsen|bohnen|mais|kokosmilch|oliven)\b/.test(norm)) return 'konserven'
  if (/\b(saft|wasser|tee|kaffee|limo|cola|bier|wein|sprudel|drink|getränk)\b/.test(norm)) return 'getraenke'
  if (/\b(mehl|zucker|backpulver|hefe|kakao|schokolade|kuvertüre|vanille|stärke|mandeln|nüsse)\b/.test(norm)) return 'backen'
  if (/\b(nudel|pasta|spaghetti|penne|reis|linsen|hafer|müsli|couscous|bulgur|quinoa|brot|toast|wrap)\b/.test(norm)) return 'trocken'
  if (/\b(hähnchen|pute|rind|schwein|hack|lachs|fisch|thunfisch|garnele|wurst|speck|schinken|salami)\b/.test(norm)) return 'fleisch_fisch'
  if (/\b(milch|käse|joghurt|quark|skyr|butter|sahne|schmand|frischkäse|ei|eier|tofu|mozzarella|feta)\b/.test(norm)) return 'kuehlregal'
  if (/\b(apfel|äpfel|banane|orange|zitrone|limette|beere|erdbeere|traube|birne|mango|ananas|kiwi|pfirsich)\b/.test(norm)) return 'obst'
  if (/\b(tomate|gurke|paprika|zwiebel|knoblauch|kartoffel|karotte|möhre|salat|spinat|brokkoli|zucchini|pilz|champignon|lauch|kohl|kürbis)\b/.test(norm)) {
    return 'gemuese'
  }
  return 'sonstiges'
}

export function estimateShelfLifeDays(name: string, explicitDays?: number): number {
  if (explicitDays != null && Number.isFinite(explicitDays) && explicitDays > 0) {
    return Math.round(explicitDays)
  }
  return findFood(name)?.shelfLifeDays ?? 7
}

export async function addToShoppingList(name: string, amount?: string): Promise<'added' | 'exists'> {
  const trimmed = name.trim()
  if (!trimmed) return 'exists'
  const norm = normalizeName(trimmed)
  const existing = await db.shopping.toArray()
  const alreadyOpen = existing.some((s) => !s.done && normalizeName(s.name) === norm)
  if (alreadyOpen) return 'exists'
  await db.shopping.add({
    name: trimmed,
    amount: amount?.trim() || undefined,
    done: false,
    addedAt: Date.now(),
  })
  return 'added'
}

export async function saveScanItems(items: ReviewScanItem[], meta: SaveScanMeta): Promise<SaveScanResult> {
  const now = Date.now()
  const [existingPantry, existingShelf] = await Promise.all([db.pantry.toArray(), db.shelf.toArray()])

  const pantryByNorm = new Map<string, PantryItem>()
  for (const p of existingPantry) {
    const key = normalizeName(p.name)
    if (key && !pantryByNorm.has(key)) pantryByNorm.set(key, p)
  }

  const shelfByLower = new Map<string, number>()
  for (const s of existingShelf) {
    if (s.id != null) shelfByLower.set(s.name.trim().toLowerCase(), s.id)
  }

  let savedCount = 0
  let updatedCount = 0
  let shelfRestockedCount = 0

  for (const item of items) {
    if (!item.keep) continue
    const trimmed = item.name.trim()
    if (!trimmed) continue

    const shelfId = shelfByLower.get(trimmed.toLowerCase())
    if (shelfId != null) {
      await db.shelf.update(shelfId, { status: 'ok' })
      shelfRestockedCount++
      savedCount++
    } else {
      const norm = normalizeName(trimmed)
      const days = estimateShelfLifeDays(trimmed, item.shelfLifeDays)
      const expiresAt = expiresAtFromDays(days, now)
      const category = item.category ?? guessCategory(trimmed)
      const existing = norm ? pantryByNorm.get(norm) : undefined

      if (existing?.id != null) {
        await db.pantry.update(existing.id, {
          level: 'viel',
          expiresAt,
          source: meta.source,
          ...(item.price != null ? { price: item.price } : {}),
          ...(item.amount != null ? { amount: item.amount } : {}),
          ...(item.unit ? { unit: item.unit } : {}),
          ...(item.nutrition ? { nutrition: item.nutrition } : {}),
          ...(item.barcode ? { barcode: item.barcode } : {}),
        })
        updatedCount++
        savedCount++
      } else {
        const newItem: PantryItem = {
          name: trimmed,
          category,
          level: 'viel',
          addedAt: now,
          expiresAt,
          source: meta.source,
          ...(item.amount != null ? { amount: item.amount } : {}),
          ...(item.unit ? { unit: item.unit } : {}),
          ...(item.price != null ? { price: item.price } : {}),
          ...(item.nutrition ? { nutrition: item.nutrition } : {}),
          ...(item.barcode ? { barcode: item.barcode } : {}),
        }
        const id = await db.pantry.add(newItem)
        if (norm) pantryByNorm.set(norm, { ...newItem, id })
        savedCount++
      }
    }

    if (item.price != null && Number.isFinite(item.price) && item.price > 0) {
      await db.prices.add({
        name: normalizeName(trimmed) || trimmed.toLowerCase(),
        price: item.price,
        ...(item.amount != null ? { amount: item.amount } : {}),
        ...(item.unit ? { unit: item.unit } : {}),
        date: now,
        ...(meta.store ? { store: meta.store } : {}),
      })
    }
  }

  if (meta.receiptSource) {
    const cleanItems: ReceiptItem[] = items.map(({ name, price, amount, unit, category, keep, reason, shelfLifeDays }) => ({
      name,
      ...(price != null ? { price } : {}),
      ...(amount != null ? { amount } : {}),
      ...(unit ? { unit } : {}),
      ...(category ? { category } : {}),
      keep,
      ...(reason ? { reason } : {}),
      ...(shelfLifeDays != null ? { shelfLifeDays } : {}),
    }))
    await db.receipts.add({
      date: now,
      ...(meta.store ? { store: meta.store } : {}),
      ...(meta.total != null ? { total: meta.total } : {}),
      source: meta.receiptSource,
      items: cleanItems,
    })
  }

  return { savedCount, updatedCount, shelfRestockedCount }
}
