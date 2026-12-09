import Dexie, { type EntityTable } from 'dexie'
import type {
  Deal,
  EmbeddingJob,
  EmbeddingRow,
  Interaction,
  MealLog,
  NutritionCacheRow,
  PantryItem,
  Photo,
  PreferenceBubble,
  PricePoint,
  Receipt,
  Recipe,
  ShelfItem,
  ShoppingItem,
  UserProfile,
} from '../types'

/**
 * Lokale Datenbank (IndexedDB via Dexie).
 * Regeln:
 *  - Nur indizierte Felder stehen im Schema-String; alle anderen Felder werden trotzdem gespeichert.
 *  - Schema-Änderungen IMMER als neue `this.version(n)` anhängen, nie alte Versionen ändern.
 *  - Verlauf (mealLogs, interactions, recipes) wird nie automatisch gelöscht.
 */
export class KitchenDB extends Dexie {
  profile!: EntityTable<UserProfile, 'id'>
  pantry!: EntityTable<PantryItem, 'id'>
  shelf!: EntityTable<ShelfItem, 'id'>
  receipts!: EntityTable<Receipt, 'id'>
  prices!: EntityTable<PricePoint, 'id'>
  shopping!: EntityTable<ShoppingItem, 'id'>
  recipes!: EntityTable<Recipe, 'id'>
  meals!: EntityTable<MealLog, 'id'>
  photos!: EntityTable<Photo, 'id'>
  interactions!: EntityTable<Interaction, 'id'>
  embeddings!: EntityTable<EmbeddingRow, 'id'>
  embeddingQueue!: EntityTable<EmbeddingJob, 'id'>
  preferences!: EntityTable<PreferenceBubble, 'id'>
  nutritionCache!: EntityTable<NutritionCacheRow, 'name'>
  deals!: EntityTable<Deal, 'id'>

  constructor() {
    super('vorratskammer')
    this.version(1).stores({
      profile: 'id',
      pantry: '++id, name, category, level, expiresAt, addedAt, barcode',
      shelf: '++id, &name, group, status',
      receipts: '++id, date, store',
      prices: '++id, name, date',
      shopping: '++id, done, addedAt',
      recipes: '++id, status, category, createdAt, mode',
      meals: '++id, date, slot, loggedAt, recipeId',
      photos: '++id, createdAt',
      interactions: '++id, recipeId, type, at',
      embeddings: '++id, [refType+refId], model, createdAt',
      embeddingQueue: '++id, createdAt',
      preferences: '++id, kind, &label',
      nutritionCache: 'name, source',
      deals: '++id, name, dealScore, validUntil',
    })
  }
}

export const db = new KitchenDB()

/** Alle Tabellen in fester Reihenfolge – für Backup/Restore. */
export const ALL_TABLES = [
  'profile',
  'pantry',
  'shelf',
  'receipts',
  'prices',
  'shopping',
  'recipes',
  'meals',
  'photos',
  'interactions',
  'embeddings',
  'embeddingQueue',
  'preferences',
  'nutritionCache',
  'deals',
] as const

export type TableName = (typeof ALL_TABLES)[number]
