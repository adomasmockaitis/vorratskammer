// Zentrale Domänen-Typen. Alles, was in IndexedDB landet, ist hier beschrieben.

export type ISODate = string // 'YYYY-MM-DD'
export type Timestamp = number // ms seit Epoch

export interface Macros {
  kcal: number
  protein: number
  carbs: number
  fat: number
  fiber: number
}

export const EMPTY_MACROS: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }

// ---------- Profil & Onboarding ----------

export type Sex = 'm' | 'w'
export type ActivityLevel = 'sitzend' | 'leicht' | 'moderat' | 'aktiv' | 'sehr_aktiv'
export type Goal = 'abnehmen' | 'halten' | 'aufbauen'

export interface BodyData {
  sex: Sex
  age: number
  heightCm: number
  weightKg: number
  activity: ActivityLevel
  goal: Goal
}

export interface UserProfile {
  id: 'me'
  onboardingDone: boolean
  appliances: string[] // Geräte-IDs aus APPLIANCES
  measuringTools: string[] // 'waage' | 'messbecher' | 'messloeffel'
  trackingEnabled: boolean
  body?: BodyData
  macroGoals?: Macros
  diet: string[] // z. B. 'vegetarisch', 'laktosefrei'
  dislikes: string[] // Freitext-Abneigungen aus Onboarding
  theme: 'light' | 'dark' | 'system'
  showModelBadge: boolean
  lastBackupAt?: Timestamp
  backupReminderDismissedAt?: Timestamp
  createdAt: Timestamp
}

// ---------- Vorrat ----------

export type StockLevel = 'viel' | 'wenig' | 'fast_leer'

export type PantryCategory =
  | 'gemuese'
  | 'obst'
  | 'kuehlregal'
  | 'fleisch_fisch'
  | 'trocken'
  | 'konserven'
  | 'tiefkuehl'
  | 'backen'
  | 'getraenke'
  | 'reste'
  | 'sonstiges'

export interface Nutrition100 {
  kcal: number
  protein: number
  carbs: number
  fat: number
  fiber: number
}

export interface PantryItem {
  id?: number
  name: string
  category: PantryCategory
  level: StockLevel
  amount?: number // optional grob, z. B. 500
  unit?: string // 'g' | 'ml' | 'Stk' ...
  addedAt: Timestamp
  expiresAt?: Timestamp // geschätztes Ablaufdatum
  price?: number // € für die gekaufte Menge
  barcode?: string
  nutrition?: Nutrition100 // pro 100 g, z. B. von OpenFoodFacts
  source: 'manuell' | 'foto' | 'bon' | 'ebon' | 'barcode' | 'diktat' | 'rest'
  isLeftover?: boolean
}

export type ShelfStatus = 'ok' | 'fast_leer' | 'leer'

export interface ShelfItem {
  id?: number
  name: string
  group: 'basis' | 'gewuerz' | 'sauce' | 'oel_essig'
  status: ShelfStatus
}

export interface ReceiptItem {
  name: string
  price?: number
  amount?: number
  unit?: string
  category?: PantryCategory
  keep: boolean // Koch-Filter: true = Kochzutat
  reason?: string // Grund fürs Aussortieren
  shelfLifeDays?: number
}

export interface Receipt {
  id?: number
  date: Timestamp
  store?: string
  total?: number
  source: 'foto' | 'ebon' | 'kuehlschrank'
  items: ReceiptItem[]
}

export interface PricePoint {
  id?: number
  name: string // normalisiert, lowercase
  price: number
  amount?: number
  unit?: string
  date: Timestamp
  store?: string
}

export interface ShoppingItem {
  id?: number
  name: string
  amount?: string
  done: boolean
  addedAt: Timestamp
  recipeTitle?: string
  store?: string // Markt, wenn aus einem Angebot
  price?: number // geschätzter oder Angebots-Preis für diesen Eintrag (€)
  priceSource?: 'angebot' | 'schaetzung'
  category?: PantryCategory
  dealId?: number
}

// ---------- Rezepte ----------

export type RecipeCategory =
  | 'pasta'
  | 'bowl'
  | 'onepot'
  | 'mexikanisch'
  | 'asiatisch'
  | 'curry'
  | 'suppe'
  | 'salat'
  | 'ofen'
  | 'fruehstueck'
  | 'schnell'
  | 'snack'
  | 'sonstiges'

export interface RecipeIngredient {
  name: string
  grams: number // exakte Grammzahl pro Gesamtrezept (bei basePortions)
  display?: string // z. B. "1 Dose (400 g)"
  inPantry?: boolean
  isStaple?: boolean // Gewürzregal – wird nicht ausgebucht
  scaling?: 'linear' | 'gedaempft' // Salz, Gewürze, Öl = gedaempft
  aiMacros?: Macros // KI-Schätzung als Fallback
}

export interface RecipeStep {
  text: string
  timerSeconds?: number
}

export interface Recipe {
  id?: number
  title: string
  subtitle?: string
  category: RecipeCategory
  cuisine?: string
  timeMinutes: number
  difficulty: 1 | 2 | 3
  dishes: number // Anzahl Töpfe/Pfannen = Abwasch
  basePortions: number
  ingredients: RecipeIngredient[]
  steps: RecipeStep[]
  tags: string[]
  macrosPerPortion?: Macros // lokal berechnet
  pricePerPortion?: number
  why?: string // kurze Begründung der KI
  mode: 'vorrat' | 'craving' | 'import' | 'kette' | 'spontan' | 'angebot'
  store?: string // Angebots-Rezept: nur Angebote dieses Markts
  goals?: DealGoal[] // Angebots-Rezept: gewählte Ziele
  chainId?: string // Zutaten-Kette: gemeinsame ID der 3 Tage
  chainDay?: number // 1–3
  chainTitle?: string
  sourceUrl?: string // Rezept-Import: Quelle
  status: 'vorschlag' | 'gespeichert' | 'gekocht' | 'verworfen'
  createdAt: Timestamp
  model?: string
  guest?: boolean
}

// ---------- Tracking ----------

export type MealSlot = 'fruehstueck' | 'mittag' | 'abend' | 'snack'

export interface MealLog {
  id?: number
  date: ISODate
  slot: MealSlot
  loggedAt: Timestamp
  title: string
  portions: number
  macros: Macros // gesamt für diese Mahlzeit
  recipeId?: number
  photoId?: number
  source: 'rezept' | 'text' | 'foto' | 'sprache' | 'manuell'
  guest?: boolean
  note?: string
}

export interface Photo {
  id?: number
  blob: Blob
  createdAt: Timestamp
}

// ---------- ML (Phase 2, Schema schon da) ----------

export type InteractionType = 'gekocht' | 'like' | 'gespeichert' | 'skip' | 'swipe_ja' | 'swipe_nein'

export interface Interaction {
  id?: number
  recipeId?: number
  recipeTitle: string
  type: InteractionType
  at: Timestamp
  guest?: boolean
  rescued?: number // Anzahl Zutaten, die kurz vor Ablauf verbraucht wurden
}

export interface EmbeddingRow {
  id?: number
  refType: 'recipe' | 'swipe' | 'preference'
  refId: number
  model: string
  vector: number[]
  createdAt: Timestamp
}

export interface EmbeddingJob {
  id?: number
  refType: EmbeddingRow['refType']
  refId: number
  text: string
  photoId?: number // optional Teller-Foto (multimodales Embedding)
  attempts: number
  createdAt: Timestamp
}

export interface PreferenceBubble {
  id?: number
  label: string
  kind: 'mag' | 'mag_nicht'
  locked: boolean
  weight: number
}

export interface NutritionCacheRow {
  name: string // lowercase key
  per100: Nutrition100
  source: 'tabelle' | 'off' | 'ki'
  updatedAt: Timestamp
}

export interface Deal {
  id?: number
  name: string
  store?: string
  price: number
  amount?: number
  unit?: string
  pricePerBase?: number // €/kg oder €/L
  dealScore?: number
  validUntil?: Timestamp
  addedAt: Timestamp
  brand?: string
  category?: PantryCategory
  refNormal?: number // Referenz-Normalpreis €/Basis
  unlocks?: number // wie viele neue Gerichte das Angebot mit dem Vorrat ermöglicht (KI-Schätzung)
  product?: string // Produkttext wie im Prospekt gedruckt
  unitPriceText?: string // gedruckter Grundpreis, z. B. "1 kg = 9.98"
  loyalty?: boolean // Preis gilt nur mit App/Karte
  uncertain?: boolean // Preis passt nach Prüfung nicht zum Grundpreis → bitte checken
  verified?: boolean // Preis passt zum gedruckten Grundpreis
  page?: number // Prospektseite
  importId?: string // gemeinsame ID eines Prospekt-Imports
  edited?: boolean // vom Nutzer korrigiert
}

export type DealGoal = 'sparen' | 'protein' | 'schnell' | 'vorrat'
