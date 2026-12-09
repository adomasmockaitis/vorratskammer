import { db } from '../db/db'
import type { Nutrition100, PantryCategory } from '../types'
import { normalizeName } from './nutrition'

export interface OffProduct {
  barcode: string
  name: string
  brand?: string
  quantity?: string
  nutrition?: Nutrition100
  category: PantryCategory
  imageUrl?: string
}

const n = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0)

function guessCategory(tags: string[]): PantryCategory {
  const t = tags.join(' ')
  if (/dairies|cheeses|yogurts|milks/.test(t)) return 'kuehlregal'
  if (/meats|fishes|seafood/.test(t)) return 'fleisch_fisch'
  if (/vegetables/.test(t)) return 'gemuese'
  if (/fruits/.test(t)) return 'obst'
  if (/frozen/.test(t)) return 'tiefkuehl'
  if (/canned/.test(t)) return 'konserven'
  if (/pastas|cereals|rices|legumes|flours/.test(t)) return 'trocken'
  if (/beverages/.test(t)) return 'getraenke'
  return 'sonstiges'
}

/** Kostenlose OpenFoodFacts-API: exakter Produktname + Nährwerte pro 100 g. Speichert Nährwerte im Cache. */
export async function lookupBarcode(barcode: string): Promise<OffProduct | null> {
  const fields = 'product_name_de,product_name,brands,quantity,nutriments,categories_tags,image_front_small_url'
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${fields}`)
  if (!res.ok) return null
  const j = await res.json()
  if (j.status !== 1 || !j.product) return null
  const p = j.product
  const nm = p.nutriments ?? {}
  const nutrition: Nutrition100 | undefined =
    nm['energy-kcal_100g'] != null
      ? {
          kcal: n(nm['energy-kcal_100g']),
          protein: n(nm.proteins_100g),
          carbs: n(nm.carbohydrates_100g),
          fat: n(nm.fat_100g),
          fiber: n(nm.fiber_100g),
        }
      : undefined
  const name: string = (p.product_name_de || p.product_name || '').trim() || `Produkt ${barcode}`
  if (nutrition) {
    await db.nutritionCache.put({ name: normalizeName(name), per100: nutrition, source: 'off', updatedAt: Date.now() })
  }
  return {
    barcode,
    name,
    brand: p.brands?.split(',')[0]?.trim(),
    quantity: p.quantity,
    nutrition,
    category: guessCategory(p.categories_tags ?? []),
    imageUrl: p.image_front_small_url,
  }
}
