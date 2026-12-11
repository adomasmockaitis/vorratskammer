import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  BookOpen,
  ChevronRight,
  Clock,
  CloudSun,
  Link as LinkIcon,
  Minus,
  Package,
  Plus,
  Recycle,
  Sparkles,
  Users,
} from 'lucide-react'
import { CRAVING_CHIPS } from '../../app/constants'
import { db } from '../../db/db'
import { cachedWeather, getWeather, weatherEnabled, type WeatherNow } from '../../lib/weather'
import { rankRecipes, type Ranking } from '../../ml/actions'
import { isBlocked } from '../../ml/taste'
import type { Recipe } from '../../types'
import { RecipeCard, RecipeHero } from '../../ui/RecipeCard'
import {
  Button,
  Card,
  Chip,
  EmptyState,
  Page,
  PageHeader,
  SectionTitle,
  Segmented,
  Skeleton,
  Toggle,
  aiErrorText,
  cx,
  toast,
} from '../../ui/kit'
import { ChainSheet } from './ChainSheet'
import { ChainView, formatChainTitle } from './ChainView'
import { ImportSheet } from './ImportSheet'
import { RecipeCostLine } from './RecipeCostLine'
import { buildContext, generateAndStore } from './recipeService'

const CRAVING_PLACEHOLDERS = [
  'Tacos mit knusprigem Topping …',
  'was Cremiges mit Pasta …',
  'Ramen für einen gemütlichen Abend …',
  'schnelles Curry mit Reis …',
  'knusprige Gnocchi aus der Pfanne …',
]

const LOADING_LINES = [
  'Schaue in deinen Kühlschrank …',
  'Wäge Gewürze ab …',
  'Kombiniere passende Aromen …',
  'Rechne Makros und Portionen aus …',
]

const ENERGY_LABELS: Record<1 | 2 | 3, string> = {
  1: 'Faul',
  2: 'Normal',
  3: 'Projekt',
}

const TIME_OPTIONS = [
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 90, label: '60+ min' },
] as const

const DISH_OPTIONS = [
  { value: 1, label: '1 Topf' },
  { value: 2, label: '2' },
  { value: 5, label: 'egal' },
] as const

export default function CookPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const modusParam = searchParams.get('modus')
  const cravingParam = searchParams.get('craving')

  const initialMode: 'vorrat' | 'craving' = useMemo(() => {
    if (cravingParam && cravingParam.trim()) return 'craving'
    if (modusParam === 'craving' || modusParam === 'lust') return 'craving'
    return 'vorrat'
  }, [cravingParam, modusParam])

  const [mode, setMode] = useState<'vorrat' | 'craving'>(initialMode)
  const [craving, setCraving] = useState(() => searchParams.get('craving') ?? '')
  const [energy, setEnergy] = useState<1 | 2 | 3>(2)
  const [maxMinutes, setMaxMinutes] = useState<number>(30)
  const [maxDishes, setMaxDishes] = useState<number>(2)
  const [portions, setPortions] = useState<number>(2)
  const [cravingChips, setCravingChips] = useState<string[]>([])
  const [guest, setGuest] = useState(false)

  const [loading, setLoading] = useState(false)
  const [batchIds, setBatchIds] = useState<number[] | null>(null)
  const [placeholderIdx, setPlaceholderIdx] = useState(0)
  const [loadingLineIdx, setLoadingLineIdx] = useState(0)
  const [weather, setWeather] = useState<WeatherNow | null>(() => (weatherEnabled() ? cachedWeather() : null))
  const [blockedState, setBlockedState] = useState<{ visible: Recipe[]; blockedLabels: string[] }>({
    visible: [],
    blockedLabels: [],
  })
  const [batchRanking, setBatchRanking] = useState<Ranking | null>(null)
  const [cookbookRanking, setCookbookRanking] = useState<Ranking | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [chainSheetOpen, setChainSheetOpen] = useState(false)
  const [activeChainId, setActiveChainId] = useState<string | null>(null)
  const [chainTitles, setChainTitles] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!weatherEnabled() || weather) return
    let cancelled = false
    getWeather(false)
      .then((w) => {
        if (!cancelled && w) setWeather(w)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [weather])

  useEffect(() => {
    if (modusParam === 'vorrat') setMode('vorrat')
    else if (modusParam === 'craving' || modusParam === 'lust') setMode('craving')
  }, [modusParam])

  useEffect(() => {
    if (cravingParam != null && cravingParam.trim() !== '') {
      setMode('craving')
      setCraving(cravingParam)
    }
  }, [cravingParam])

  useEffect(() => {
    const t = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % CRAVING_PLACEHOLDERS.length)
    }, 3200)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!loading) {
      setLoadingLineIdx(0)
      return
    }
    const t = setInterval(() => {
      setLoadingLineIdx((i) => (i + 1) % LOADING_LINES.length)
    }, 2200)
    return () => clearInterval(t)
  }, [loading])

  const pantryCount = useLiveQuery(() => db.pantry.count(), [])
  const embeddingCount = useLiveQuery(() => db.embeddings.count(), []) ?? 0
  const lockedDislikesKey =
    useLiveQuery(async () => {
      const rows = await db.preferences
        .where('kind')
        .equals('mag_nicht')
        .filter((p) => p.locked)
        .toArray()
      return rows
        .map((r) => r.label)
        .sort()
        .join('|')
    }, []) ?? ''

  const batchRecipes = useLiveQuery(async () => {
    if (batchIds && batchIds.length > 0) {
      const rows = await db.recipes.bulkGet(batchIds)
      return rows.filter((r): r is Recipe => Boolean(r && r.status !== 'verworfen'))
    }
    const all = await db.recipes.where('status').equals('vorschlag').toArray()
    if (!all.length) return []
    all.sort((a, b) => b.createdAt - a.createdAt)
    const newestAt = all[0].createdAt
    return all.filter((r) => Math.abs(newestAt - r.createdAt) <= 5000)
  }, [batchIds])

  const cookbook = useLiveQuery(async () => {
    const rows = await db.recipes.where('status').anyOf(['gespeichert', 'gekocht']).toArray()
    return rows.sort((a, b) => b.createdAt - a.createdAt)
  }, [])

  const recentChains = useLiveQuery(async () => {
    const rows = await db.recipes
      .where('mode')
      .equals('kette')
      .filter((r) => Boolean(r.chainId) && r.status !== 'verworfen')
      .toArray()
    const grouped = new Map<string, Recipe[]>()
    for (const r of rows) {
      if (!r.chainId) continue
      const list = grouped.get(r.chainId) ?? []
      list.push(r)
      grouped.set(r.chainId, list)
    }
    const entries = Array.from(grouped.entries()).map(([chainId, items]) => {
      const sorted = [...items].sort((a, b) => (a.chainDay ?? 0) - (b.chainDay ?? 0))
      const createdAt = Math.max(...sorted.map((r) => r.createdAt))
      return { chainId, items: sorted, createdAt }
    })
    entries.sort((a, b) => b.createdAt - a.createdAt)
    return entries.slice(0, 3)
  }, [])

  useEffect(() => {
    if (!batchRecipes || batchRecipes.length === 0) {
      setBlockedState({ visible: [], blockedLabels: [] })
      return
    }
    let cancelled = false
    Promise.all(
      batchRecipes.map(async (recipe) => ({
        recipe,
        label: await isBlocked(recipe),
      })),
    )
      .then((results) => {
        if (cancelled) return
        const visible: Recipe[] = []
        const blockedLabels: string[] = []
        for (const item of results) {
          if (item.label) blockedLabels.push(item.label)
          else visible.push(item.recipe)
        }
        setBlockedState({ visible, blockedLabels })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [batchRecipes, lockedDislikesKey])

  const visibleBatchIds = useMemo(
    () => blockedState.visible.map((r) => r.id).filter((id): id is number => id != null),
    [blockedState.visible],
  )
  const visibleBatchKey = visibleBatchIds.join(',')

  const cookbookIds = useMemo(
    () => (cookbook ?? []).map((r) => r.id).filter((id): id is number => id != null),
    [cookbook],
  )
  const cookbookKey = cookbookIds.join(',')

  useEffect(() => {
    if (visibleBatchIds.length === 0) {
      setBatchRanking(null)
      return
    }
    let cancelled = false
    rankRecipes(visibleBatchIds)
      .then((res) => {
        if (!cancelled) setBatchRanking(res)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [visibleBatchKey, embeddingCount])

  useEffect(() => {
    if (cookbookIds.length === 0) {
      setCookbookRanking(null)
      return
    }
    let cancelled = false
    rankRecipes(cookbookIds)
      .then((res) => {
        if (!cancelled) setCookbookRanking(res)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [cookbookKey, embeddingCount])

  const orderedBatch = useMemo(() => {
    const items = blockedState.visible
    if (!batchRanking || batchRanking.order.length === 0) return items
    const byId = new Map<number, Recipe>()
    for (const r of items) {
      if (r.id != null) byId.set(r.id, r)
    }
    const ordered: Recipe[] = []
    const seen = new Set<number>()
    for (const id of batchRanking.order) {
      const r = byId.get(id)
      if (r) {
        ordered.push(r)
        seen.add(id)
      }
    }
    for (const r of items) {
      if (r.id == null || !seen.has(r.id)) ordered.push(r)
    }
    return ordered
  }, [blockedState.visible, batchRanking])

  const orderedCookbook = useMemo(() => {
    const items = cookbook ?? []
    if (!cookbookRanking || cookbookRanking.order.length === 0) return items
    const byId = new Map<number, Recipe>()
    for (const r of items) {
      if (r.id != null) byId.set(r.id, r)
    }
    const ordered: Recipe[] = []
    const seen = new Set<number>()
    for (const id of cookbookRanking.order) {
      const r = byId.get(id)
      if (r) {
        ordered.push(r)
        seen.add(id)
      }
    }
    for (const r of items) {
      if (r.id == null || !seen.has(r.id)) ordered.push(r)
    }
    return ordered
  }, [cookbook, cookbookRanking])

  const blockedNotice = useMemo(() => {
    const count = blockedState.blockedLabels.length
    if (!count) return null
    const uniqueLabels = Array.from(new Set(blockedState.blockedLabels))
    if (count === 1) return `1 Vorschlag wegen „${uniqueLabels[0]}“ ausgeblendet`
    if (uniqueLabels.length === 1) return `${count} Vorschläge wegen „${uniqueLabels[0]}“ ausgeblendet`
    return `${count} Vorschläge wegen ${uniqueLabels.map((l) => `„${l}“`).join(', ')} ausgeblendet`
  }, [blockedState.blockedLabels])

  const showNotReadyHint =
    (orderedBatch.length > 0 && batchRanking != null && !batchRanking.ready) ||
    (orderedBatch.length === 0 && orderedCookbook.length > 0 && cookbookRanking != null && !cookbookRanking.ready)

  const handleModeChange = (next: 'vorrat' | 'craving') => {
    setMode(next)
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('modus', next)
    if (next === 'vorrat') nextParams.delete('craving')
    setSearchParams(nextParams, { replace: true })
  }

  const toggleChip = (chip: string) => {
    setCravingChips((prev) =>
      prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip],
    )
  }

  const handleGenerate = async () => {
    if (loading) return
    setLoading(true)
    try {
      const ctx = await buildContext({
        mode,
        craving,
        energy,
        maxMinutes,
        maxDishes,
        portions,
        cravingChips,
        guest,
      })
      const { ids } = await generateAndStore(ctx)
      setBatchIds(ids)
      if (!ids.length) {
        toast('Keine Rezepte zurückbekommen – versuch es noch einmal.', 'info')
      }
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Page>
      <PageHeader
        eyebrow="Worauf hast du Lust?"
        title="Kochen"
        right={
          weatherEnabled() && weather ? (
            <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-[12px] font-semibold text-ink-2 shadow-card">
              <CloudSun className="size-3.5 text-amber" />
              <span className="num text-ink">{weather.tempC} °C</span>
              <span>· {weather.label}</span>
            </div>
          ) : undefined
        }
      />

      <div className="space-y-4">
        <Segmented
          value={mode}
          onChange={handleModeChange}
          options={[
            { value: 'vorrat', label: 'Aus Vorrat' },
            { value: 'craving', label: 'Freie Lust' },
          ]}
        />

        {mode === 'vorrat' && pantryCount === 0 && (
          <Card className="border-amber/30 bg-amber-soft/50 p-4">
            <div className="flex items-start gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-amber-soft text-amber">
                <Package className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-bold text-ink">
                  Dein Vorrat ist leer – scanne was ein oder probier Freie Lust
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="sage"
                    size="sm"
                    onClick={() => navigate('/vorrat')}
                  >
                    Vorrat füllen
                  </Button>
                  <Button
                    variant="soft"
                    size="sm"
                    onClick={() => handleModeChange('craving')}
                  >
                    Freie Lust
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        )}

        {mode === 'craving' && (
          <Card className="p-4">
            <label className="block">
              <span className="mb-2 block text-[13px] font-semibold text-ink-2">
                Ich hab Bock auf …
              </span>
              <textarea
                rows={3}
                value={craving}
                onChange={(e) => setCraving(e.target.value)}
                placeholder={CRAVING_PLACEHOLDERS[placeholderIdx]}
                className="w-full resize-none rounded-2xl border border-line bg-bg px-4 py-3 text-[16px] text-ink placeholder:text-ink-3 outline-none focus:border-terra"
              />
            </label>
          </Card>
        )}

        {/* Bento-Karte: Bock-auf-Kochen */}
        <Card className="space-y-5 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-bold">Bock-auf-Kochen</h2>
            <span className="rounded-full bg-terra-soft px-2.5 py-0.5 text-[12px] font-semibold text-terra">
              {ENERGY_LABELS[energy]}
            </span>
          </div>

          {/* Energie-Slider 1–3 */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-ink-2">Energie heute</span>
            </div>
            <input
              type="range"
              min={1}
              max={3}
              step={1}
              value={energy}
              onChange={(e) => setEnergy(Number(e.target.value) as 1 | 2 | 3)}
              aria-label="Energie-Level"
              className="w-full accent-terra"
            />
            <div className="mt-1.5 flex justify-between text-[12px] font-semibold">
              {([1, 2, 3] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setEnergy(lvl)}
                  className={cx(
                    'tap rounded-lg px-2 py-0.5',
                    energy === lvl ? 'text-terra' : 'text-ink-3',
                  )}
                >
                  {ENERGY_LABELS[lvl]}
                </button>
              ))}
            </div>
          </div>

          {/* Zeit-Chips */}
          <div>
            <p className="mb-2 text-[13px] font-semibold text-ink-2">Maximale Zeit</p>
            <div className="flex flex-wrap gap-2">
              {TIME_OPTIONS.map((t) => (
                <Chip
                  key={t.value}
                  active={maxMinutes === t.value}
                  onClick={() => setMaxMinutes(t.value)}
                >
                  {t.label}
                </Chip>
              ))}
            </div>
          </div>

          {/* Abwasch-Limit & Portionen */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-[13px] font-semibold text-ink-2">Abwasch-Limit</p>
              <div className="flex flex-wrap gap-2">
                {DISH_OPTIONS.map((d) => (
                  <Chip
                    key={d.value}
                    active={maxDishes === d.value}
                    onClick={() => setMaxDishes(d.value)}
                  >
                    {d.label}
                  </Chip>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[13px] font-semibold text-ink-2">Portionen</p>
              <div className="inline-flex items-center gap-3 rounded-2xl border border-line bg-bg px-3 py-1.5">
                <button
                  type="button"
                  aria-label="Portionen verringern"
                  onClick={() => setPortions((p) => Math.max(1, p - 1))}
                  className="tap grid size-8 place-items-center rounded-full bg-card-2 text-ink"
                >
                  <Minus className="size-4" />
                </button>
                <span className="num min-w-[2rem] text-center text-[16px] font-bold">
                  {portions}
                </span>
                <button
                  type="button"
                  aria-label="Portionen erhöhen"
                  onClick={() => setPortions((p) => Math.min(12, p + 1))}
                  className="tap grid size-8 place-items-center rounded-full bg-card-2 text-ink"
                >
                  <Plus className="size-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Craving-Chips */}
          <div>
            <p className="mb-2 text-[13px] font-semibold text-ink-2">Stimmung (optional)</p>
            <div className="flex flex-wrap gap-2">
              {CRAVING_CHIPS.map((c) => (
                <Chip
                  key={c}
                  active={cravingChips.includes(c)}
                  onClick={() => toggleChip(c)}
                >
                  {c}
                </Chip>
              ))}
            </div>
          </div>

          {/* Gäste-/Sondermodus */}
          <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
            <div className="flex items-center gap-2.5">
              <Users className="size-4 shrink-0 text-ink-3" />
              <div>
                <p className="text-[14px] font-semibold">Gäste-/Sondermodus</p>
                <p className="text-[12px] text-ink-3">zählt nicht für dein Geschmacksprofil</p>
              </div>
            </div>
            <Toggle checked={guest} onChange={setGuest} label="Gäste- und Sondermodus" />
          </div>
        </Card>

        <Button
          variant="primary"
          size="lg"
          className="w-full"
          loading={loading}
          icon={<Sparkles className="size-5" />}
          onClick={handleGenerate}
        >
          Rezepte generieren
        </Button>

        {/* Bento-Zeile: Import & Zutaten-Kette */}
        <div className="grid grid-cols-2 gap-3">
          <Card
            onClick={() => setImportOpen(true)}
            className="flex items-center gap-3 p-3.5"
          >
            <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-terra-soft text-terra">
              <LinkIcon className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold text-ink">Rezept importieren</p>
              <p className="truncate text-[12px] text-ink-3">Link, Video, Bild, Text</p>
            </div>
          </Card>

          <Card
            onClick={() => setChainSheetOpen(true)}
            className="flex items-center gap-3 p-3.5"
          >
            <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sage-soft text-sage">
              <Recycle className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold text-ink">Zutaten-Kette</p>
              <p className="truncate text-[12px] text-ink-3">3-Tage-Plan</p>
            </div>
          </Card>
        </div>
      </div>

      {/* Ladezustand */}
      {loading && (
        <section className="mt-7 space-y-4">
          <p className="animate-fade text-center text-[14px] font-semibold text-terra">
            {LOADING_LINES[loadingLineIdx]}
          </p>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="overflow-hidden rounded-card border border-line bg-card shadow-card"
            >
              <Skeleton className="h-28 w-full rounded-none" />
              <div className="space-y-3 p-4">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Ergebnis-Batch */}
      {!loading && batchRecipes && batchRecipes.length > 0 && (
        <section>
          <SectionTitle>
            {batchIds ? 'Deine frischen Ideen' : 'Letzte Vorschläge'}
          </SectionTitle>
          {blockedNotice && (
            <p className="mb-3 rounded-2xl bg-card-2 px-3.5 py-2 text-[12px] font-medium text-ink-2">
              {blockedNotice}
            </p>
          )}
          {showNotReadyHint && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-card-2 px-3.5 py-2.5 text-[12px] text-ink-2">
              <span>Match-Score erscheint, sobald dein Geschmacksprofil steht</span>
              <Link to="/swipe" className="shrink-0 font-semibold text-terra">
                Swipe starten
              </Link>
            </div>
          )}
          <div className="space-y-4">
            {orderedBatch.map((recipe, idx) => (
              <RecipeCard
                key={recipe.id ?? `${recipe.title}-${idx}`}
                recipe={recipe}
                matchScore={recipe.id != null ? batchRanking?.scores.get(recipe.id) : undefined}
                explore={recipe.id != null && recipe.id === batchRanking?.exploreId}
                index={idx}
                onClick={() => recipe.id != null && navigate(`/kochen/rezept/${recipe.id}`)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Deine Ketten */}
      {recentChains && recentChains.length > 0 && (
        <section>
          <SectionTitle>Deine Ketten</SectionTitle>
          <div className="space-y-3">
            {recentChains.map((chain) => (
              <Card
                key={chain.chainId}
                onClick={() => setActiveChainId(chain.chainId)}
                className="p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Recycle className="size-4 shrink-0 text-sage" />
                    <h3 className="truncate text-[15px] font-bold text-ink">
                      {formatChainTitle(chainTitles[chain.chainId] ?? chain.items[0]?.chainTitle, chain.createdAt)}
                    </h3>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-ink-3" />
                </div>
                <ol className="mt-2.5 space-y-1.5">
                  {chain.items.map((dish, idx) => (
                    <li
                      key={dish.id ?? `${chain.chainId}-${idx}`}
                      className="flex items-center gap-2 text-[13px] text-ink-2"
                    >
                      <span className="num grid size-5 shrink-0 place-items-center rounded-full bg-sage-soft text-[11px] font-bold text-sage">
                        {dish.chainDay ?? idx + 1}
                      </span>
                      <span className="truncate font-medium">{dish.title}</span>
                    </li>
                  ))}
                </ol>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Kochbuch */}
      <section>
        <SectionTitle
          action={
            orderedCookbook.length > 0 ? (
              <span className="num text-[12px] font-semibold text-ink-3">
                {orderedCookbook.length} {orderedCookbook.length === 1 ? 'Rezept' : 'Rezepte'}
              </span>
            ) : undefined
          }
        >
          Kochbuch
        </SectionTitle>

        {orderedBatch.length === 0 && showNotReadyHint && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-card-2 px-3.5 py-2.5 text-[12px] text-ink-2">
            <span>Match-Score erscheint, sobald dein Geschmacksprofil steht</span>
            <Link to="/swipe" className="shrink-0 font-semibold text-terra">
              Swipe starten
            </Link>
          </div>
        )}

        {orderedCookbook.length > 0 ? (
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
            {orderedCookbook.map((r) => {
              const score = r.id != null ? cookbookRanking?.scores.get(r.id) : undefined
              const isExplore = r.id != null && r.id === cookbookRanking?.exploreId
              return (
                <article
                  key={r.id}
                  onClick={() => r.id != null && navigate(`/kochen/rezept/${r.id}`)}
                  className="tap w-56 shrink-0 cursor-pointer overflow-hidden rounded-card border border-line bg-card shadow-card"
                >
                  <div className="relative">
                    <RecipeHero recipe={r} />
                    <span
                      className={cx(
                        'absolute top-3 right-3 rounded-full px-2 py-0.5 text-[11px] font-bold backdrop-blur',
                        r.status === 'gekocht'
                          ? 'bg-sage text-white'
                          : 'bg-card/90 text-ink',
                      )}
                    >
                      {r.status === 'gekocht' ? 'Gekocht' : 'Gespeichert'}
                    </span>
                    {isExplore && (
                      <span className="absolute bottom-2.5 left-3 rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-bold text-ink backdrop-blur">
                        Mal was Neues
                      </span>
                    )}
                    {score != null && (
                      <span className="absolute right-3 bottom-2.5 flex items-center gap-1 rounded-full bg-ink/85 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur">
                        <Sparkles className="size-3" />
                        <span className="num">{Math.round(score)} %</span>
                      </span>
                    )}
                  </div>
                  <div className="p-3.5">
                    <h3 className="line-clamp-2 text-[15px] leading-snug font-bold">{r.title}</h3>
                    <div className="mt-2 flex items-center justify-between text-[12px] text-ink-3">
                      <span className="flex items-center gap-1">
                        <Clock className="size-3.5" />
                        <span className="num font-semibold text-ink-2">{r.timeMinutes} min</span>
                      </span>
                      {r.macrosPerPortion && (
                        <span className="num font-semibold text-sage">
                          {Math.round(r.macrosPerPortion.kcal)} kcal
                        </span>
                      )}
                    </div>
                    <RecipeCostLine recipe={r} className="mt-1.5 text-[11px]" />
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <Card>
            <EmptyState
              icon={<BookOpen className="size-7" />}
              title="Noch keine Rezepte gespeichert"
              text="Speichere oder koche ein Rezept, dann findest du es hier jederzeit wieder."
            />
          </Card>
        )}
      </section>

      <ImportSheet
        open={importOpen}
        onClose={() => setImportOpen(false)}
      />

      <ChainSheet
        open={chainSheetOpen}
        onClose={() => setChainSheetOpen(false)}
        onCreated={(id, title) => {
          setChainTitles((prev) => ({ ...prev, [id]: title }))
          setActiveChainId(id)
        }}
      />

      <ChainView
        chainId={activeChainId}
        title={activeChainId ? chainTitles[activeChainId] : undefined}
        onClose={() => setActiveChainId(null)}
      />
    </Page>
  )
}
