/**
 * Alle KI-Aufgaben der App an einer Stelle. UI-Code ruft NUR diese Funktionen auf,
 * nie direkt `generate()`. Jede Funktion = genau ein logischer Request (inkl. Failover im Router).
 */
import type { Macros, PantryCategory, Recipe, RecipeCategory, ReceiptItem, RecipeIngredient } from '../types'
import { generate, type Part } from './aiRouter'
import { blobToBase64, toInlinePart } from '../lib/image'

// ---------- Schema-Bausteine (OpenAPI-Subset für responseSchema) ----------

const S = {
  str: { type: 'STRING' },
  num: { type: 'NUMBER' },
  int: { type: 'INTEGER' },
  bool: { type: 'BOOLEAN' },
  arr: (items: object) => ({ type: 'ARRAY', items }),
  obj: (properties: Record<string, object>, required = Object.keys(properties)) => ({ type: 'OBJECT', properties, required }),
  enm: (values: string[]) => ({ type: 'STRING', enum: values }),
}

const MACROS = S.obj({ kcal: S.num, protein: S.num, carbs: S.num, fat: S.num, fiber: S.num })

export const PANTRY_CATEGORIES: PantryCategory[] = [
  'gemuese', 'obst', 'kuehlregal', 'fleisch_fisch', 'trocken', 'konserven', 'tiefkuehl', 'backen', 'getraenke', 'reste', 'sonstiges',
]
export const RECIPE_CATEGORIES: RecipeCategory[] = [
  'pasta', 'bowl', 'onepot', 'mexikanisch', 'asiatisch', 'curry', 'suppe', 'salat', 'ofen', 'fruehstueck', 'schnell', 'snack', 'sonstiges',
]

const TONE =
  'Du bist die Küchen-KI einer deutschen Koch-App. Schreib locker, klar und modern auf Deutsch – keine Floskeln, keine Emojis.'

// ---------- 1. Rezepte generieren (ein Request → 3–5 Rezepte) ----------

export interface RecipeContext {
  mode: 'vorrat' | 'craving'
  craving?: string
  pantry: { name: string; level: string; expiresInDays?: number }[]
  shelf: string[]
  appliances: string[]
  measuringTools: string[]
  diet: string[]
  dislikes: string[]
  likes?: string[]
  energy: 1 | 2 | 3 // 1 = faul, 3 = Lust auf Projekt
  maxMinutes: number
  maxDishes: number
  cravingChips: string[]
  portions: number
  remainingMacros?: Macros // offenes Tagesbudget
  weather?: string
  guest?: boolean
}

const RECIPE_SCHEMA = S.obj({
  recipes: S.arr(
    S.obj(
      {
        title: S.str,
        subtitle: S.str,
        category: S.enm(RECIPE_CATEGORIES),
        cuisine: S.str,
        timeMinutes: S.int,
        difficulty: S.int,
        dishes: S.int,
        basePortions: S.int,
        why: S.str,
        tags: S.arr(S.str),
        ingredients: S.arr(
          S.obj(
            { name: S.str, grams: S.num, display: S.str, inPantry: S.bool, isStaple: S.bool, scaling: S.enm(['linear', 'gedaempft']), aiMacros: MACROS },
            ['name', 'grams', 'inPantry', 'isStaple'],
          ),
        ),
        steps: S.arr(S.obj({ text: S.str, timerSeconds: S.int }, ['text'])),
      },
      ['title', 'category', 'timeMinutes', 'difficulty', 'dishes', 'basePortions', 'ingredients', 'steps', 'tags'],
    ),
  ),
})

export type RawRecipe = Omit<Recipe, 'id' | 'mode' | 'status' | 'createdAt'>
const RECIPE_ITEM_SCHEMA = (RECIPE_SCHEMA as unknown as { properties: { recipes: { items: object } } }).properties.recipes.items

export async function generateRecipes(ctx: RecipeContext, signal?: AbortSignal) {
  const lines: string[] = []
  if (ctx.mode === 'vorrat') {
    lines.push('MODUS: Koche hauptsächlich aus dem Vorrat. Nutze bald ablaufende Zutaten bevorzugt. Max. 2 fehlende Zutaten pro Rezept.')
  } else {
    lines.push(`MODUS: Freie Lust / Craving. Wunsch: "${ctx.craving || 'Überrasch mich'}". Der Vorrat ist nur ein Bonus; fehlende Zutaten sind ok.`)
  }
  lines.push(
    `VORRAT: ${ctx.pantry.length ? ctx.pantry.map((p) => `${p.name} (${p.level}${p.expiresInDays != null ? `, läuft ab in ${p.expiresInDays} T` : ''})`).join('; ') : 'leer'}`,
    `GEWÜRZREGAL (immer da, nicht als fehlend zählen): ${ctx.shelf.join(', ') || 'Salz, Pfeffer, Öl'}`,
    `GERÄTE: ${ctx.appliances.join(', ') || 'Herd'} – nutze nur diese.`,
    `MESS-UTENSILIEN: ${ctx.measuringTools.join(', ') || 'keine'}`,
    `ENERGIE: ${['', 'sehr faul – minimaler Aufwand', 'normal', 'Lust auf ein kleines Projekt'][ctx.energy]}; max. ${ctx.maxMinutes} Minuten; max. ${ctx.maxDishes} Töpfe/Pfannen/Bleche.`,
    `PORTIONEN: ${ctx.portions}`,
  )
  if (ctx.cravingChips.length) lines.push(`LUST AUF: ${ctx.cravingChips.join(', ')}`)
  if (ctx.diet.length) lines.push(`ERNÄHRUNG: ${ctx.diet.join(', ')} (strikt einhalten)`)
  if (ctx.dislikes.length) lines.push(`MAG NICHT (vermeiden): ${ctx.dislikes.join(', ')}`)
  if (ctx.likes?.length) lines.push(`MAG: ${ctx.likes.join(', ')}`)
  if (ctx.remainingMacros)
    lines.push(
      `OFFENES TAGESBUDGET pro Portion ungefähr: ${Math.round(ctx.remainingMacros.kcal)} kcal, ${Math.round(ctx.remainingMacros.protein)} g Protein – passe die Rezepte grob daran an.`,
    )
  if (ctx.weather) lines.push(`WETTER: ${ctx.weather} (subtiler Kontext)`)
  if (ctx.guest) lines.push('GÄSTE-MODUS: Darf etwas besonderer/beeindruckender sein.')

  const system = `${TONE}
Erzeuge 4 unterschiedliche Rezepte (verschiedene Kategorien/Küchen).
Wenn Vorlieben (MAG) angegeben sind: 3 Rezepte treffen klar diesen Geschmack, 1 Rezept ist bewusst etwas Neues zum Entdecken (Tag "entdecken").
Regeln:
- "grams" = exakte Grammzahl der Zutat für ALLE basePortions zusammen (Flüssigkeiten: ml ≈ g). Keine 0-Werte außer bei "nach Geschmack".
- "display" = menschenlesbare Menge (z. B. "1 Dose (400 g)", "2 Zehen").
- "inPantry" = true, wenn die Zutat im Vorrat oder Gewürzregal ist. "isStaple" = true für Gewürzregal-Zutaten (Salz, Gewürze, Öl, Sojasauce, Brühe …).
- "scaling" = "gedaempft" für Salz, Gewürze, Chili, Bratöl; sonst "linear".
- "aiMacros" = deine Schätzung der Nährwerte für genau diese Grammzahl.
- "dishes" = Anzahl benutzter Töpfe/Pfannen/Bleche. "difficulty" 1–3.
- Schritte kurz und konkret, Zeitangaben im Text ausschreiben (z. B. "10 Minuten köcheln"), timerSeconds wenn es eine Wartezeit gibt.
- "why" = ein kurzer Satz, warum das gerade passt.`

  const res = await generate<{ recipes: RawRecipe[] }>({
    task: 'kreativ',
    system,
    parts: [{ text: lines.join('\n') }],
    schema: RECIPE_SCHEMA,
    signal,
  })
  const recipes = (res.data.recipes ?? []).filter((r) => r?.title && r.ingredients?.length)
  return { recipes: recipes.map(sanitizeRecipe), model: res.model }
}

export function sanitizeRecipe(r: RawRecipe): RawRecipe {
  return {
    ...r,
    category: RECIPE_CATEGORIES.includes(r.category) ? r.category : 'sonstiges',
    difficulty: (Math.min(3, Math.max(1, Math.round(r.difficulty || 1))) as 1 | 2 | 3),
    dishes: Math.max(1, Math.round(r.dishes || 1)),
    basePortions: Math.max(1, Math.round(r.basePortions || 2)),
    timeMinutes: Math.max(1, Math.round(r.timeMinutes || 20)),
    tags: r.tags ?? [],
    ingredients: r.ingredients.map((i) => ({ ...i, grams: Math.max(0, Number(i.grams) || 0) })),
    steps: (r.steps ?? []).map((s) => (typeof s === 'string' ? { text: s } : s)),
  }
}

// ---------- 2. Scanner: Foto (Kühlschrank / Papierbon) & eBon-Text ----------

const SCAN_SCHEMA = S.obj({
  store: S.str,
  total: S.num,
  items: S.arr(
    S.obj(
      {
        name: S.str,
        price: S.num,
        amount: S.num,
        unit: S.str,
        category: S.enm(PANTRY_CATEGORIES),
        keep: S.bool,
        reason: S.str,
        shelfLifeDays: S.int,
      },
      ['name', 'keep', 'category'],
    ),
  ),
})

const FILTER_RULES = `Koch-Filter:
- keep=true für alles, womit man kochen/backen/ein Gericht zubereiten kann (auch Grenzfälle wie dunkle Schokolade, Sahne, Wein zum Kochen, Nüsse).
- keep=false für Süßigkeiten zum Naschen (Gummibärchen, Chips), Softdrinks/Eistee/Energy, Alkohol zum Trinken, Drogerie/Haushalt (Spülmittel, Zahnpasta), Pfand, Tüten, Rabattzeilen. Gib dann einen kurzen "reason".
- Produktnamen vom Bon in normale deutsche Zutatennamen übersetzen ("HAEHN.BRUSTFILET" → "Hähnchenbrustfilet"), Marken weglassen.
- amount+unit nur, wenn erkennbar (g, kg, ml, l, Stk). price = Preis in € für diese Position.
- shelfLifeDays = grob geschätzte Haltbarkeit ab heute bei normaler Lagerung.`

export type ScanKind = 'kuehlschrank' | 'bon'

export interface ScanResult {
  store?: string
  total?: number
  items: ReceiptItem[]
  model: string
}

export async function scanImages(images: Blob[], kind: ScanKind): Promise<ScanResult> {
  const parts: Part[] = [
    {
      text:
        kind === 'kuehlschrank'
          ? 'Liste alle erkennbaren Lebensmittel auf diesem Foto (Kühlschrank/Vorratsschrank/Einkauf). Keine Preise.'
          : 'Das ist ein Kassenbon. Lies alle Positionen aus.',
    },
  ]
  for (const img of images) parts.push(await toInlinePart(img))
  const res = await generate<{ store?: string; total?: number; items: ReceiptItem[] }>({
    task: 'schnell',
    system: `${TONE}\n${FILTER_RULES}`,
    parts,
    schema: SCAN_SCHEMA,
  })
  return { ...res.data, items: res.data.items ?? [], model: res.model }
}

/** eBon-PDF: Text wird lokal extrahiert, die KI strukturiert + filtert (Kassenbon-Filter-Kette). */
export async function parseReceiptText(text: string): Promise<ScanResult> {
  const res = await generate<{ store?: string; total?: number; items: ReceiptItem[] }>({
    task: 'filter',
    system: `${TONE}\nDas ist der Text eines digitalen Kassenbons (eBon).\n${FILTER_RULES}`,
    parts: [{ text: text.slice(0, 12000) }],
    schema: SCAN_SCHEMA,
  })
  return { ...res.data, items: res.data.items ?? [], model: res.model }
}

/** Diktat/Freitext → strukturierte Vorratsliste ("zwei Paprika, ein Kilo Kartoffeln, Feta"). */
export async function parsePantryText(text: string): Promise<ScanResult> {
  const res = await generate<{ items: ReceiptItem[] }>({
    task: 'schnell',
    system: `${TONE}\nWandle die gesprochene/getippte Liste in Vorrats-Einträge um.\n${FILTER_RULES}`,
    parts: [{ text }],
    schema: SCAN_SCHEMA,
  })
  return { items: res.data.items ?? [], model: res.model }
}

// ---------- 3. Zutat tauschen ----------

const SWAP_SCHEMA = S.obj({
  options: S.arr(
    S.obj({ name: S.str, grams: S.num, display: S.str, inPantry: S.bool, note: S.str, aiMacros: MACROS }, ['name', 'grams', 'inPantry', 'note']),
  ),
})

export interface SwapOption extends Pick<RecipeIngredient, 'name' | 'grams' | 'display' | 'inPantry' | 'aiMacros'> {
  note: string
}

export async function swapIngredient(recipeTitle: string, ingredient: RecipeIngredient, pantry: string[]) {
  const res = await generate<{ options: SwapOption[] }>({
    task: 'schnell',
    system: `${TONE}\nSchlag 2–4 Ersatz-Zutaten vor. Bevorzuge Zutaten aus dem Vorrat (inPantry=true) und sortiere die zuerst. "grams" = passende Menge als Ersatz, "note" = ein kurzer Hinweis, was sich ändert.`,
    parts: [
      {
        text: `Rezept: ${recipeTitle}\nZu ersetzen: ${ingredient.name} (${ingredient.grams} g)\nVorrat: ${pantry.join(', ') || 'leer'}`,
      },
    ],
    schema: SWAP_SCHEMA,
  })
  return { options: res.data.options ?? [], model: res.model }
}

// ---------- 4. Quick-Log (Text / Foto / Sprachnachricht) ----------

const QUICKLOG_SCHEMA = S.obj({
  title: S.str,
  items: S.arr(S.obj({ name: S.str, grams: S.num, aiMacros: MACROS })),
  total: MACROS,
  confidence: S.enm(['hoch', 'mittel', 'niedrig']),
})

export interface QuickLogResult {
  title: string
  items: { name: string; grams: number; aiMacros: Macros }[]
  total: Macros
  confidence: 'hoch' | 'mittel' | 'niedrig'
  model: string
}

export async function quickLog(input: { text?: string; image?: Blob; audio?: Blob }): Promise<QuickLogResult> {
  const parts: Part[] = []
  if (input.text) parts.push({ text: `Gegessen: ${input.text}` })
  if (input.image) parts.push({ text: 'Foto der Mahlzeit:' }, await toInlinePart(input.image))
  if (input.audio) parts.push({ text: 'Sprachnachricht, was gegessen wurde:' }, await toInlinePart(input.audio))
  const res = await generate<Omit<QuickLogResult, 'model'>>({
    task: 'schnell',
    system: `${TONE}\nErfasse, was gegessen wurde. Zerlege in Komponenten mit realistischen Grammzahlen (übliche Portionsgrößen in Deutschland, wenn nichts gesagt wird) und schätze die Nährwerte. "title" = kurzer Name der Mahlzeit.`,
    parts,
    schema: QUICKLOG_SCHEMA,
  })
  return { ...res.data, items: res.data.items ?? [], model: res.model }
}

// ---------- 5. Angebots-Trüffelschwein: Prospekt (PDF-Seiten/Screenshots) auslesen ----------

const DEAL_SCHEMA = S.obj({
  store: S.str,
  validUntil: S.str,
  deals: S.arr(
    S.obj(
      {
        name: S.str,
        brand: S.str,
        price: S.num,
        amount: S.num,
        unit: S.enm(['g', 'kg', 'ml', 'l', 'stk']),
        category: S.enm(PANTRY_CATEGORIES),
        cookable: S.bool,
      },
      ['name', 'price', 'unit', 'cookable'],
    ),
  ),
})

export interface RawDeal {
  name: string
  brand?: string
  price: number
  amount?: number
  unit: 'g' | 'kg' | 'ml' | 'l' | 'stk'
  category?: PantryCategory
  cookable: boolean
}

/** Liest Angebote aus Prospekt-Seiten (Bilder) oder Prospekt-Text. */
export async function extractDeals(input: { images?: Blob[]; text?: string; pdf?: Blob }) {
  const today = new Date().toISOString().slice(0, 10)
  const parts: Part[] = [{ text: `Das ist ein Supermarkt-Prospekt. Heute ist ${today}. Lies ALLE Lebensmittel-Angebote aus, von allen Seiten.` }]
  if (input.pdf) parts.push({ inlineData: { mimeType: 'application/pdf', data: await blobToBase64(input.pdf) } })
  if (input.text) parts.push({ text: input.text.slice(0, 100000) })
  for (const img of input.images ?? []) parts.push(await toInlinePart(img))
  const res = await generate<{ store?: string; validUntil?: string; deals: RawDeal[] }>({
    task: 'schnell',
    system: `${TONE}
Regeln:
- Nur Lebensmittel. "cookable" = true, wenn man damit kochen kann (keine Süßigkeiten, Softdrinks, Alkohol zum Trinken, Drogerie).
- "name" = normaler deutscher Zutatenname ohne Marke ("Hähnchenbrustfilet"), Marke in "brand".
- "price" = Angebotspreis in € für die angegebene Packung. "amount"+"unit" = Packungsgröße (z. B. 500 g, 1 l, 10 stk). Bei "je kg" → amount 1, unit kg.
- Mehrfachpreise ("2 für 3 €") auf eine Packung umrechnen.
- "validUntil" = Enddatum der Angebote als YYYY-MM-DD, falls erkennbar. Steht kein Jahr dabei, nimm das Jahr, das zum heutigen Datum passt (nächstes Vorkommen dieses Datums ab heute). Nicht erkennbar → leerer String. "store" = Markt (Rewe, Lidl, …).`,
    parts,
    schema: DEAL_SCHEMA,
  })
  return { ...res.data, deals: (res.data.deals ?? []).filter((d) => d?.name && d.price > 0), model: res.model }
}

/** Wie viele neue Gerichte ein Angebot mit dem Vorrat ermöglicht (ein Request für alle Top-Deals). */
export async function rateDealUnlocks(dealNames: string[], pantry: string[], shelf: string[]) {
  const res = await generate<{ items: { name: string; unlocks: number; dishes: string[] }[] }>({
    task: 'schnell',
    system: `${TONE}\nBewerte für jedes Angebot, wie viele realistische Gerichte es ZUSAMMEN mit dem vorhandenen Vorrat und Gewürzregal ermöglicht, die vorher nicht gingen (0–6). Nenne bis zu 3 Beispielgerichte.`,
    parts: [{ text: `Angebote: ${dealNames.join('; ')}\nVorrat: ${pantry.join(', ') || 'leer'}\nGewürzregal: ${shelf.join(', ')}` }],
    schema: S.obj({ items: S.arr(S.obj({ name: S.str, unlocks: S.int, dishes: S.arr(S.str) })) }),
  })
  return { items: res.data.items ?? [], model: res.model }
}

// ---------- 6. Supermarkt-Spontan-Check ----------

export interface SpontanDish {
  title: string
  category: RecipeCategory
  timeMinutes: number
  uses: string[] // genutzte Zutaten aus Vorrat + neue Produkte
  missing: string[] // was zusätzlich fehlt (möglichst nichts)
  why: string
}

export async function spontanCheck(products: string[], pantry: string[], shelf: string[], appliances: string[], dislikes: string[]) {
  const res = await generate<{ dishes: SpontanDish[] }>({
    task: 'schnell',
    system: `${TONE}\nDer Nutzer steht im Supermarkt und überlegt, ob er diese Produkte kaufen soll. Nenne 3–5 konkrete Gerichte, die mit den neuen Produkten + Vorrat + Gewürzregal sofort gehen. Bevorzuge Gerichte ohne weitere fehlende Zutaten. Nur mit diesen Geräten: ${appliances.join(', ') || 'Herd'}.${dislikes.length ? ` Vermeide: ${dislikes.join(', ')}.` : ''}`,
    parts: [{ text: `Neue Produkte: ${products.join(', ')}\nVorrat: ${pantry.join(', ') || 'leer'}\nGewürzregal: ${shelf.join(', ')}` }],
    schema: S.obj({
      dishes: S.arr(
        S.obj({ title: S.str, category: S.enm(RECIPE_CATEGORIES), timeMinutes: S.int, uses: S.arr(S.str), missing: S.arr(S.str), why: S.str }),
      ),
    }),
  })
  return { dishes: res.data.dishes ?? [], model: res.model }
}

// ---------- 7. Rezept-Importer ----------

export interface ImportInput {
  youtubeUrl?: string
  video?: Blob
  images?: Blob[]
  text?: string
}

const YT_RE = /^(https?:\/\/)?(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|live\/)|youtu\.be\/)[\w-]{6,}/i
export const isYoutubeUrl = (u: string) => YT_RE.test(u.trim())

/** Extrahiert genau ein Rezept aus YouTube-Link (nativ per file_uri), Video, Screenshots oder Text. */
export async function importRecipe(input: ImportInput, pantry: string[], shelf: string[]) {
  const parts: Part[] = []
  if (input.youtubeUrl) parts.push({ fileData: { fileUri: input.youtubeUrl.trim() } })
  if (input.video) {
    if (input.video.size > 19 * 1024 * 1024) throw new Error('Das Video ist zu groß (max. ~19 MB). Kürz es oder nimm Screenshots.')
    parts.push(await toInlinePart(input.video))
  }
  for (const img of input.images ?? []) parts.push(await toInlinePart(img))
  if (input.text) parts.push({ text: `Rezepttext:\n${input.text.slice(0, 15000)}` })
  parts.push({ text: `Vorrat: ${pantry.join(', ') || 'leer'}\nGewürzregal: ${shelf.join(', ')}` })
  const res = await generate<RawRecipe>({
    task: 'kreativ',
    temperature: 0.2,
    system: `${TONE}
Extrahiere aus dem Material GENAU EIN Rezept auf Deutsch (übersetzen, falls nötig). Erfinde nichts dazu, schätze nur fehlende Mengen realistisch.
- "grams" = exakte Grammzahl für alle basePortions (Flüssigkeiten ml ≈ g), "display" = Originalangabe.
- "inPantry" = true, wenn im Vorrat oder Gewürzregal. "isStaple" für Gewürze/Öl/Salz/Saucen-Basics. "scaling" gedaempft für Salz/Gewürze/Öl.
- "aiMacros" = Schätzung für genau diese Grammzahl. Schritte kurz, Zeitangaben ausschreiben.`,
    parts,
    schema: RECIPE_ITEM_SCHEMA,
  })
  if (!res.data?.title || !res.data.ingredients?.length) throw new Error('Darin wurde kein Rezept gefunden.')
  return { recipe: sanitizeRecipe(res.data), model: res.model }
}

// ---------- 8. Zutaten-Kette (Zero-Waste, 3 Tage) ----------

export interface ChainDayRaw {
  day: number
  note: string // was an diesem Tag aufgebraucht wird
  recipe: RawRecipe
}

export async function ingredientChain(focus: string[], ctx: Pick<RecipeContext, 'pantry' | 'shelf' | 'appliances' | 'diet' | 'dislikes' | 'portions'>) {
  const res = await generate<{ title: string; days: ChainDayRaw[] }>({
    task: 'kreativ',
    system: `${TONE}
Plane eine 3-Tage-Zutaten-Kette: drei aufeinander aufbauende Gerichte (Tag 1–3), die die FOKUS-Zutaten komplett aufbrauchen (große/frische Packungen). Verteile die Mengen sinnvoll, plane Reste von Tag 1 als Zutat für Tag 2/3 ein, wo es passt. Abwechslungsreich (verschiedene Küchen).
Rezept-Regeln wie immer: "grams" für alle basePortions, isStaple für Gewürzregal, scaling gedaempft für Gewürze/Öl, aiMacros schätzen. "note" = kurz, was an dem Tag verbraucht wird. "title" = Name der Kette.`,
    parts: [
      {
        text: [
          `FOKUS (aufbrauchen): ${focus.join(', ')}`,
          `VORRAT: ${ctx.pantry.map((p) => p.name).join(', ') || 'leer'}`,
          `GEWÜRZREGAL: ${ctx.shelf.join(', ')}`,
          `GERÄTE: ${ctx.appliances.join(', ')}`,
          `PORTIONEN je Tag: ${ctx.portions}`,
          ctx.diet.length ? `ERNÄHRUNG: ${ctx.diet.join(', ')}` : '',
          ctx.dislikes.length ? `MAG NICHT: ${ctx.dislikes.join(', ')}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      },
    ],
    schema: S.obj({ title: S.str, days: S.arr(S.obj({ day: S.int, note: S.str, recipe: RECIPE_ITEM_SCHEMA })) }),
  })
  const days = (res.data.days ?? []).filter((d) => d?.recipe?.title).map((d) => ({ ...d, recipe: sanitizeRecipe(d.recipe) }))
  if (!days.length) throw new Error('Die Kette konnte nicht geplant werden.')
  return { title: res.data.title || 'Zutaten-Kette', days, model: res.model }
}
