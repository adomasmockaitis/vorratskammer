# Vorratskammer – Architektur

Statische, local-first PWA (React 19 + TypeScript + Vite 8 + Tailwind 4) für GitHub Pages.
Kein Backend. Alle Daten in IndexedDB (Dexie). KI nur über den Gemini-Key des Nutzers (BYOK, `localStorage`).

## Ordnerstruktur

```
src/
  main.tsx               Einstieg, Service Worker
  index.css              Design-Tokens (Light/Dark), Animationen
  types.ts               Alle Domänen-Typen (was in IndexedDB liegt)
  db/db.ts               Dexie-Schema (versioniert, nie alte Versionen ändern)
  ai/
    apiKey.ts            Key in localStorage
    aiRouter.ts          Modell-Ketten, Failover, Circuit Breaker, embed(), testApiKey()
    tasks.ts             ALLE KI-Aufgaben (Rezepte, Scan, eBon, Diktat, Tausch, Quick-Log)
  lib/
    nutritionTable.ts    Lokale Nährwerttabelle (~170 Zutaten), Dichten, Stückgewichte, Haltbarkeit
    nutrition.ts         Lookup, deterministische Makro-Berechnung, Preis/Portion
    scaler.ts            Utensilien-smarter Portionsskalierer (gedämpfte Gewürze, Haushaltsmaße)
    macros.ts            Mifflin-St Jeor → Tagesziele
    dates.ts             todayISO, Mahlzeit-Slot nach Uhrzeit, relative Tage
    image.ts             Kompression (≤1024 px, WebP), Base64, toInlinePart()
    pdf.ts               eBon-Text extrahieren, PDF-Seiten rendern (pdfjs)
    openFoodFacts.ts     Barcode → Name + Nährwerte (cached)
    speech.ts            Web Speech Diktat, MediaRecorder
    wakeLock.ts          useWakeLock()
    timers.ts            Zeitangaben in Schritten finden
    backup.ts            JSON-Export/Import inkl. Fotos, Backup-Erinnerung
  ui/
    kit.tsx              Page, PageHeader, SectionTitle, Card, Button, IconButton, Chip, Segmented,
                         Toggle, Field, inputClass, Sheet, Ring, Bar, MacroMini, EmptyState,
                         Skeleton, toast(), ToastHost, aiErrorText(), cx()
    RecipeCard.tsx       Rezeptkarte ohne Foto (Kategorie-Verlauf + Muster + Icon), RecipeHero, CATEGORY_STYLE
  app/
    App.tsx              HashRouter, Routen, Onboarding-Gate
    BottomNav.tsx        5 Tabs
    ModelBadge.tsx       zeigt, welches Modell geantwortet hat
    useProfile.ts        useProfile(), updateProfile()
    theme.ts             Light/Dark/System
    constants.ts         Geräte, Mess-Utensilien, Gewürzregal-Defaults, Diäten, Craving-Chips, Labels
  features/
    onboarding/          Key + Test, Küche, Gewürzregal, Makros
    today/               Heute: Makros, Slots, Quick-Log, Ablauf-Radar
    cook/                Generator, Rezept-Detail, Koch-Modus, Tausch, "Hab ich gegessen"
    pantry/              Vorrat, Gewürzregal, Scanner, Einkaufsliste
    taste/               (Phase 2) Geschmack & Verlauf
    profile/             Einstellungen, Modell-Status, Backup
```

## Routen (HashRouter)

`/` Heute · `/kochen` · `/kochen/rezept/:id` · `/kochen/modus/:id` · `/vorrat` · `/geschmack` · `/profil`.
Onboarding wird angezeigt, solange `profile.onboardingDone` false ist oder kein Key gespeichert ist.

## Dexie-Schema (v1)

| Tabelle | Index | Inhalt |
|---|---|---|
| profile | id (`'me'`) | Geräte, Utensilien, Makroziele, Theme, Backup-Zeitpunkt |
| pantry | ++id, name, category, level, expiresAt, addedAt, barcode | Vorrat mit Mengenstufe, Ablauf, Preis, Nährwerten |
| shelf | ++id, &name, group, status | Gewürz- & Saucen-Regal (wird nie automatisch ausgebucht) |
| receipts | ++id, date, store | gescannte Bons (inkl. aussortierter Positionen) |
| prices | ++id, name, date | Preis-Historie pro Zutat (für Preis/Portion, Deal-Score) |
| shopping | ++id, done, addedAt | Einkaufsliste |
| recipes | ++id, status, category, createdAt, mode | Vorschläge, gespeicherte, gekochte Rezepte |
| meals | ++id, date, slot, loggedAt, recipeId | unbegrenztes Food-Tagebuch mit Makros |
| photos | ++id, createdAt | Teller-Fotos als Blob |
| interactions | ++id, recipeId, type, at | ML-Signale (gekocht, like, skip, swipe) |
| embeddings | ++id, [refType+refId], model, createdAt | 768-Dim-Vektoren (Phase 2) |
| embeddingQueue | ++id, createdAt | offene Embeddings bei Ausfall (Phase 2) |
| preferences | ++id, kind, &label | Vorlieben-/Abneigungs-Bubbles (Phase 2) |
| nutritionCache | name | Nährwerte aus OpenFoodFacts/KI |
| deals | ++id, name, dealScore, validUntil | Angebote (Phase 3) |

## KI-Router

- `generate({ task, system, parts, schema })` – genau ein Versuch pro Modell, Ketten in `TASK_CHAINS`:
  - `kreativ`: gemini-4-hydrogen → 3.8-flash → 3.6-flash → 3-flash → 3.5-flash-lite → 3.1-flash-lite → gemma-4-31b-it → gemma-4-26b-a4b-it
  - `schnell`: 3.5-flash-lite → 3.1-flash-lite → 4-hydrogen → 3.8-flash → gemma-4-31b-it → gemma-4-26b-a4b-it
  - `filter` (eBon): gemini-decision-1 → 3.5-flash-lite → 3.1-flash-lite → gemma-4-31b-it
- 429/500/503 → Modell 5 min Cooldown (localStorage `vk.modelState`), sofort nächstes Modell.
- 404/„not found“ → 24 h überspringen. 401/403 → `AiKeyError`, kein Failover.
- Gemma: System-Prompt + Schema werden in den Prompt gezogen, JSON wird tolerant geparst.
- Alle Modelle aus → `AiExhaustedError` (UI zeigt `aiErrorText(e)`).
- `embed()` mit `gemini-embedding-2` → `gemini-embedding-001`, 768 Dimensionen.

## Regeln für Feature-Code

- KI nur über `src/ai/tasks.ts`. Fehler immer mit `toast(aiErrorText(e), 'error')`.
- Makros immer deterministisch über `computeRecipeMacros()` / `lookupPer100()`; KI-Werte nur als Fallback.
- Daten-Lesen mit `useLiveQuery` aus `dexie-react-hooks`.
- Farben nur über Tokens (`bg-bg`, `bg-card`, `bg-card-2`, `border-line`, `text-ink`, `text-ink-2`, `text-ink-3`,
  `bg-terra`, `text-sage`, `bg-sage-soft`, `bg-amber-soft`, …) – nie Hex-Werte in Komponenten (Ausnahme: Rezept-Kategorien).
- Zahlen mit Klasse `num` (Plus Jakarta Sans, tabular-nums). Überschriften automatisch Plus Jakarta Sans.
- Icons: `lucide-react`. Texte locker, kurz, Deutsch, kein Amtsdeutsch.
- Mobile-first, max. Breite `max-w-xl`, Tap-Feedback mit Klasse `tap`, Sheets statt Modals.

## Phase 2: ML-Gehirn (`src/ml/`)

| Datei | Zweck |
|---|---|
| `embeddings.ts` | Async-Queue (`enqueueEmbedding`, `processQueue`, `backfillEmbeddings`), `vectorsByRef`, `activeEmbeddingModel` (Vektoren verschiedener Modelle werden nie gemischt) |
| `taste.ts` | Geschmacksvektor mit Gewichten je Interaktion + Time Decay (Halbwertszeit 45 T), `matchScores` (Perzentil 35–99 %), `banditOrder` (ε = 0.2), `isBlocked` (gesperrte Bubbles), `learnedPromptHints` |
| `radar.ts` | Geschmacks-Radar aus transparenten Merkmalen (`recipeAxes`, `computeRadar`) |
| `pca.ts` | `pca2()` – lokale PCA per Power-Iteration für die 2D-Galaxie |
| `swipeDeck.ts` | 15 Cold-Start-Gerichte + `RADAR_AXES` |
| `actions.ts` | UI-Einstieg: `recordSwipe`, `recordInteraction`, `upsertBubble`, `deleteBubble`, `rankRecipes` |
| `vec.ts` | Vektor-Mathe (cosine, normalize, mean …) |
| `../lib/weather.ts` | Open-Meteo, Standort nur nach Klick, 1 h Cache, `weatherContext()` |

Gäste-Modus: Interaktionen mit `guest: true` zählen nie fürs Profil. Embeddings laufen beim App-Start
und 1,5 s nach jedem neuen Job; bei Ausfall bleiben Jobs in der Queue (max. 8 Versuche).

## Phase 3: Angebote, Import, Ketten

- **Deal-Score** (`src/lib/deals.ts`): Grundpreis normieren (€/kg, €/l, €/Stk) → Referenz = Median der eigenen Bon-Preise, sonst `referencePrices.ts` (deutsche Normal-/Discounterpreise). Rabatt × 20 (max. 8) + 1, wenn unter Discounter-Normalpreis, + bis 2 für „schaltet neue Gerichte frei“ (ein KI-Call für die Top 12). Nicht-Kochbares = 0.
- **KI-Aufgaben** (`src/ai/tasks.ts` 5–8): `extractDeals` (Prospekt-Text oder Seitenbilder), `rateDealUnlocks`, `spontanCheck`, `importRecipe` (YouTube nativ per `fileData.fileUri`, Video ≤ 19 MB inline, Bilder, Text), `ingredientChain` (3 Tage).
- **Speichern** aller KI-Rezepte über `storeRawRecipes` (`features/cook/recipeService.ts`): Vorratsabgleich, Makros, Preis, Embedding-Queue.
- **Ketten**: Rezepte mit `mode: 'kette'`, gemeinsamer `chainId`, `chainDay` 1–3, `chainTitle`.
- **PWA**: Screens per `React.lazy` nachgeladen, `navigator.storage.persist()`, Install-Banner (`app/InstallBanner.tsx`), Manifest-Shortcuts (Kochen, Vorrat, Angebote via `#/vorrat?tab=angebote`), Toast „Offline bereit“.

## Prospekte seitenweise, Rezept-Kosten, Einkaufsliste mit Preisen

- **Prospekt-Import** (`features/pantry/dealService.ts`, `dealImportJob.ts`): Jede Seite wird einzeln gerendert (`lib/pdf.ts → openPdfPages`, ~1500 px); je 6 Seiten gehen als markierte Bilder ("Seite N") in EINER Anfrage an die Kette `prospekt` (Flash Lite zuerst). Liefert ein Paket für weniger als die Hälfte der Seiten Angebote oder scheitert es, werden dessen Seiten einzeln nachgelesen. Gemessen (REWE KW 50): 5–8 Seiten pro Anfrage genauso genau wie einzeln; alle 29 auf einmal ging mit 3.5 Flash Lite (73 s, mehr Fehler), mit 3.1 Flash Lite nur Seite 1. Der gedruckte Grundpreis wird mitgelesen und im Code gegengerechnet (`lib/deals.ts → checkDeal`, ±3 %). Unstimmige Angebote einer Seite gehen in einen zweiten Durchgang (Kette `pruefen`, gründlicheres Modell). Bleibt es unstimmig, wird die Menge aus Preis ÷ Grundpreis abgeleitet und das Angebot als „Bitte prüfen“ markiert. Angebote ohne lesbaren Preis (nur App) fallen weg. Ein gedruckter „statt“-Preis ist Vergleichspreis vor der Tabelle.
  Test mit echtem REWE-Prospekt KW 50 (29 Seiten): 204 von 207 prüfbaren Angeboten passten direkt zum Grundpreis, die 3 übrigen (Abtropfgewicht, „oder“-Größen) wurden erkannt.
- Der Import läuft als Hintergrund-Job auf Modulebene. `app/DealImportNotice.tsx` zeigt in jedem Tab Fortschritt und am Ende „Prospekt fertig analysiert“ mit Sprung zu den Angeboten.
- **Rezept-Kosten** (`lib/recipeCost.ts`, Hook `features/cook/useRecipeCost.ts`): Vorrat = 0 € („hätte gekostet“), Regal ignoriert, fehlende Zutaten → günstigstes aktives Angebot (ganze Packungen), sonst Schätzung (eigener Bon-Preis, sonst Mittel aus Supermarkt- und Discounter-Normalpreis). Zwei Sichten: Einkauf (ganze Packungen) und Portion (anteilig). Optional auf einen Markt beschränkt.
- **Angebots-Rezepte** (`ai/tasks.ts → dealRecipes`, `recipeService.generateDealRecipesAndStore`): Markt + Ziele (Sparen, Protein, Schnell, Vorrat zuerst), gespeichert als `mode: 'angebot'`.
- **Einkaufsliste**: Einträge tragen Markt, Preis und Kategorie (`addCostLinesToShopping`), Ansicht nach Markt oder Kategorie mit Summen.
