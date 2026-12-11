import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft,
  ArrowLeftRight,
  Bookmark,
  ChefHat,
  Clock,
  CookingPot,
  Euro,
  ExternalLink,
  Heart,
  Info,
  Minus,
  Play,
  Plus,
  Recycle,
  ShoppingBasket,
  Sparkles,
  ThumbsDown,
  UtensilsCrossed,
} from 'lucide-react'
import { useProfile } from '../../app/useProfile'
import type { SwapOption } from '../../ai/tasks'
import { db } from '../../db/db'
import { computePricePerPortion, computeRecipeMacros } from '../../lib/nutrition'
import { computeRecipeCost, euro, loadCostContext } from '../../lib/recipeCost'
import { isDamped, scaleIngredients, toolsFromProfile, type ScaledIngredient } from '../../lib/scaler'
import { formatClock } from '../../lib/timers'
import { rankRecipes, recordInteraction } from '../../ml/actions'
import type { RecipeIngredient } from '../../types'
import { RecipeHero } from '../../ui/RecipeCard'
import {
  Button,
  Card,
  Chip,
  EmptyState,
  IconButton,
  MACRO_COLORS,
  Page,
  SectionTitle,
  Skeleton,
  cx,
  toast,
} from '../../ui/kit'
import { EatenSheet } from './EatenSheet'
import { SwapSheet } from './SwapSheet'
import { addCostLinesToShopping, isIngredientAvailable } from './recipeService'
import { useRecipeCost } from './useRecipeCost'

export { EatenSheet } from './EatenSheet'

const DIFFICULTY_LABELS: Record<1 | 2 | 3, string> = {
  1: 'Einfach',
  2: 'Mittel',
  3: 'Anspruchsvoll',
}

function safeExternalUrl(url: string): string {
  const trimmed = url.trim()
  if (!trimmed) return '#'
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
}

export default function RecipeDetail() {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const profile = useProfile()
  const recipeId = Number(id)
  const storeParam = searchParams.get('store')?.trim() || undefined

  const state = useLiveQuery(async () => {
    if (!Number.isFinite(recipeId) || recipeId <= 0) return { ready: true as const, recipe: undefined }
    const recipe = await db.recipes.get(recipeId)
    return { ready: true as const, recipe }
  }, [recipeId])

  const pantry = useLiveQuery(() => db.pantry.toArray(), [])
  const shelf = useLiveQuery(() => db.shelf.toArray(), [])
  const embeddingCount = useLiveQuery(() => db.embeddings.count(), []) ?? 0
  const likeRows = useLiveQuery(
    () =>
      Number.isFinite(recipeId) && recipeId > 0
        ? db.interactions
            .where('recipeId')
            .equals(recipeId)
            .filter((i) => i.type === 'like')
            .toArray()
        : [],
    [recipeId],
  )

  const recipe = state?.recipe
  const liked = (likeRows?.length ?? 0) > 0

  const chainRecipes = useLiveQuery(async () => {
    const cid = recipe?.chainId
    if (!cid) return []
    const rows = await db.recipes
      .where('mode')
      .equals('kette')
      .filter((r) => r.chainId === cid && r.status !== 'verworfen')
      .toArray()
    return rows.sort((a, b) => (a.chainDay ?? 0) - (b.chainDay ?? 0))
  }, [recipe?.chainId])

  const [portions, setPortions] = useState(2)
  const [costStore, setCostStore] = useState<string | undefined>(storeParam)
  const [swapIndex, setSwapIndex] = useState<number | null>(null)
  const [eatenOpen, setEatenOpen] = useState(false)
  const [matchScore, setMatchScore] = useState<number | null>(null)

  const dealStores = useLiveQuery(async () => {
    const now = Date.now()
    const all = await db.deals.toArray()
    const seen = new Set<string>()
    const list: string[] = []
    for (const d of all) {
      if (d.validUntil != null && d.validUntil < now) continue
      const st = d.store?.trim()
      if (!st) continue
      const key = st.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      list.push(st)
    }
    return list.sort((a, b) => a.localeCompare(b, 'de'))
  }, []) ?? []

  useEffect(() => {
    if (recipe) {
      setPortions(recipe.basePortions || 2)
    }
  }, [recipe?.id, recipe?.basePortions])

  useEffect(() => {
    setCostStore(storeParam ?? (recipe?.mode === 'angebot' ? recipe.store?.trim() || undefined : undefined))
  }, [storeParam, recipe?.id, recipe?.mode, recipe?.store])

  const cost = useRecipeCost(recipe, { store: costStore, portions })

  const availableStores = useMemo(() => {
    if (!costStore) return dealStores
    const exists = dealStores.some((s) => s.toLowerCase() === costStore.toLowerCase())
    return exists ? dealStores : [costStore, ...dealStores]
  }, [dealStores, costStore])

  useEffect(() => {
    const idNum = recipe?.id
    if (idNum == null) {
      setMatchScore(null)
      return
    }
    let cancelled = false
    rankRecipes([idNum])
      .then((res) => {
        if (!cancelled) setMatchScore(res.scores.get(idNum) ?? null)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [recipe?.id, embeddingCount])

  const tools = useMemo(
    () => toolsFromProfile(profile?.measuringTools ?? []),
    [profile?.measuringTools],
  )

  const scaled = useMemo(() => {
    if (!recipe) return []
    return scaleIngredients(recipe.ingredients, recipe.basePortions || 1, portions, tools)
  }, [recipe, portions, tools])

  const pantryNames = useMemo(() => (pantry ?? []).map((p) => p.name), [pantry])
  const shelfNames = useMemo(
    () => (shelf ?? []).filter((s) => s.status !== 'leer').map((s) => s.name),
    [shelf],
  )

  if (!state) {
    return (
      <Page>
        <Skeleton className="h-44 w-full" />
        <div className="mt-4 space-y-3">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </Page>
    )
  }

  if (!recipe) {
    return (
      <Page>
        <EmptyState
          icon={<ChefHat className="size-7" />}
          title="Rezept nicht gefunden"
          text="Vielleicht wurde es gelöscht oder der Link stimmt nicht mehr."
          action={
            <Button variant="primary" onClick={() => navigate('/kochen')}>
              Zurück zum Kochen
            </Button>
          }
        />
      </Page>
    )
  }

  const basePortions = Math.max(1, recipe.basePortions || 1)
  const showDampingHint =
    portions !== basePortions && scaled.some((ing) => isDamped(ing))
  const scaleRatioText = (() => {
    const r = portions / basePortions
    return Number.isInteger(r) ? String(r) : r.toFixed(1).replace('.', ',')
  })()

  const indexedScaled = scaled.map((ing, idx) => ({ ing, idx }))
  const mainIngredients = indexedScaled.filter(({ ing }) => !ing.isStaple)
  const stapleIngredients = indexedScaled.filter(({ ing }) => ing.isStaple)

  const handleSave = async () => {
    if (recipe.id == null) return
    const nextStatus = recipe.status === 'gespeichert' ? 'vorschlag' : 'gespeichert'
    await db.recipes.update(recipe.id, { status: nextStatus })
    if (nextStatus === 'gespeichert') {
      await recordInteraction(recipe.id, 'gespeichert')
      toast('Im Kochbuch gespeichert')
    } else {
      toast('Aus dem Kochbuch entfernt', 'info')
    }
  }

  const handleToggleLike = async () => {
    if (recipe.id == null) return
    if (!liked) {
      await recordInteraction(recipe.id, 'like')
      toast('Gefällt dir – fürs Profil gemerkt')
    } else {
      await db.interactions
        .where('recipeId')
        .equals(recipe.id)
        .filter((i) => i.type === 'like')
        .delete()
      toast('Like entfernt', 'info')
    }
  }

  const handleAddMissing = async () => {
    const lines =
      cost?.lines ?? computeRecipeCost(recipe, await loadCostContext(costStore), portions).lines
    const hasMissing = lines.some(
      (l) => l.source === 'angebot' || l.source === 'schaetzung' || l.source === 'unbekannt',
    )
    if (!hasMissing) {
      toast('Alle Zutaten sind schon da', 'info')
      return
    }
    const count = await addCostLinesToShopping(recipe.title, lines)
    if (count === 0) {
      toast('Steht schon auf der Einkaufsliste', 'info')
    } else {
      toast(`${count} ${count === 1 ? 'Zutat' : 'Zutaten'} auf die Einkaufsliste gesetzt`)
    }
  }

  const handleDiscard = async () => {
    if (recipe.id == null) return
    await db.recipes.update(recipe.id, { status: 'verworfen' })
    await recordInteraction(recipe.id, 'skip')
    toast('Verworfen', 'info')
    navigate('/kochen')
  }

  const handleSwapSelect = async (opt: SwapOption) => {
    if (swapIndex == null || recipe.id == null) return
    const current = recipe.ingredients[swapIndex]
    if (!current) return

    const updatedIng: RecipeIngredient = {
      ...current,
      name: opt.name,
      grams: Math.max(0, Number(opt.grams) || current.grams),
      display: opt.display,
      aiMacros: opt.aiMacros ?? current.aiMacros,
    }
    updatedIng.inPantry = isIngredientAvailable(updatedIng, pantryNames, shelfNames)

    const nextIngredients = recipe.ingredients.map((item, idx) =>
      idx === swapIndex ? updatedIng : item,
    )

    const [macrosPerPortion, pricePerPortion] = await Promise.all([
      computeRecipeMacros({ ingredients: nextIngredients, basePortions }),
      computePricePerPortion({ ingredients: nextIngredients, basePortions }),
    ])

    await db.recipes.update(recipe.id, {
      ingredients: nextIngredients,
      macrosPerPortion,
      pricePerPortion,
    })

    setSwapIndex(null)
    toast(`${current.name} gegen ${opt.name} getauscht`)
  }

  const displayPortionPrice = cost ? cost.portionCost : recipe.pricePerPortion
  const macros = recipe.macrosPerPortion

  const renderIngredientRow = ({ ing, idx }: { ing: ScaledIngredient; idx: number }) => (
    <button
      key={`${ing.name}-${idx}`}
      type="button"
      onClick={() => setSwapIndex(idx)}
      className="tap flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-card px-3.5 py-3 text-left"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          className={cx(
            'size-2.5 shrink-0 rounded-full',
            ing.inPantry ? 'bg-sage' : 'bg-amber',
          )}
          aria-label={ing.inPantry ? 'Im Vorrat' : 'Fehlt'}
        />
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-ink">{ing.name}</p>
          <p className="text-[12px] text-ink-3">
            {ing.inPantry ? 'da' : 'fehlt'} · tippen zum Tauschen
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="num text-[14px] font-bold text-ink-2">{ing.label}</span>
        <ArrowLeftRight className="size-3.5 text-ink-3" />
      </div>
    </button>
  )

  return (
    <>
      {/* Großer Hero mit Zurück-Button als Overlay */}
      <div className="relative mx-auto w-full max-w-xl">
        <RecipeHero recipe={recipe} big />
        <button
          type="button"
          aria-label="Zurück"
          onClick={() => navigate(-1)}
          className="tap absolute top-12 left-3 grid size-10 place-items-center rounded-full bg-card/85 text-ink shadow-card backdrop-blur"
        >
          <ArrowLeft className="size-5" />
        </button>
      </div>

      <Page className="pb-44">
        {/* Kopfbereich */}
        <header className="pt-4">
          {(recipe.mode === 'import' || recipe.sourceUrl || recipe.chainId) && (
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              {recipe.mode === 'import' && (
                <span className="inline-flex items-center rounded-full bg-terra-soft px-2.5 py-0.5 text-[11px] font-bold text-terra">
                  Importiert
                </span>
              )}
              {recipe.sourceUrl && (
                <a
                  href={safeExternalUrl(recipe.sourceUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="tap inline-flex items-center gap-1 rounded-full border border-line bg-card px-2.5 py-0.5 text-[11px] font-semibold text-ink-2"
                >
                  <span>Quelle</span>
                  <ExternalLink className="size-3" />
                </a>
              )}
              {recipe.chainId && (
                <span className="num inline-flex items-center gap-1 rounded-full bg-sage-soft px-2.5 py-0.5 text-[11px] font-bold text-sage">
                  <Recycle className="size-3" />
                  <span>Tag {recipe.chainDay ?? 1} von 3</span>
                </span>
              )}
            </div>
          )}

          <div className="flex items-start justify-between gap-3">
            <h1 className="text-[26px] leading-tight font-bold">{recipe.title}</h1>
            {matchScore != null && (
              <span className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-sage-soft px-2.5 py-1 text-[12px] font-bold text-sage">
                <Sparkles className="size-3.5" />
                <span className="num">{Math.round(matchScore)} %</span>
              </span>
            )}
          </div>
          {recipe.subtitle && (
            <p className="mt-1 text-[15px] text-ink-2">{recipe.subtitle}</p>
          )}
          {recipe.why && (
            <p className="mt-2.5 text-[14px] italic text-ink-2">{recipe.why}</p>
          )}

          {/* Meta-Zeile */}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-ink-2">
            <span className="flex items-center gap-1.5">
              <Clock className="size-4 text-ink-3" />
              <span className="num font-semibold">{recipe.timeMinutes} min</span>
            </span>

            <span className="flex items-center gap-1.5">
              <span className="flex items-center gap-1" aria-hidden>
                {[1, 2, 3].map((d) => (
                  <span
                    key={d}
                    className={cx(
                      'size-2 rounded-full',
                      d <= recipe.difficulty ? 'bg-terra' : 'bg-line',
                    )}
                  />
                ))}
              </span>
              <span className="font-medium">{DIFFICULTY_LABELS[recipe.difficulty]}</span>
            </span>

            <span className="flex items-center gap-1.5">
              <CookingPot className="size-4 text-ink-3" />
              <span className="num font-semibold">{recipe.dishes}</span>
              <span>{recipe.dishes === 1 ? 'Topf' : 'Töpfe'}</span>
            </span>

            {displayPortionPrice != null && (
              <span className="flex items-center gap-1">
                <Euro className="size-3.5 text-ink-3" />
                <span className="num font-semibold">
                  {displayPortionPrice.toFixed(2).replace('.', ',')}
                </span>
                <span className="text-ink-3">/Port.</span>
              </span>
            )}
          </div>

          {recipe.chainId && chainRecipes && chainRecipes.length > 1 && (
            <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl border border-line bg-card p-1.5 shadow-card">
              {chainRecipes.map((dayRecipe, idx) => {
                const isCurrent = dayRecipe.id === recipe.id
                const dayNum = dayRecipe.chainDay ?? idx + 1
                return (
                  <button
                    key={dayRecipe.id ?? `day-${dayNum}-${idx}`}
                    type="button"
                    disabled={isCurrent || dayRecipe.id == null}
                    onClick={() => {
                      if (dayRecipe.id != null && !isCurrent) {
                        navigate(`/kochen/rezept/${dayRecipe.id}`, { replace: true })
                      }
                    }}
                    className={cx(
                      'tap rounded-xl px-2 py-2 text-left transition-colors',
                      isCurrent
                        ? 'bg-sage text-white'
                        : 'bg-card-2 text-ink-2',
                    )}
                  >
                    <p className="num text-[11px] font-bold uppercase tracking-wide">
                      Tag {dayNum}
                    </p>
                    <p className={cx('truncate text-[12px] font-semibold', isCurrent ? 'text-white' : 'text-ink')}>
                      {dayRecipe.title}
                    </p>
                  </button>
                )
              })}
            </div>
          )}
        </header>

        {/* Makro-Bento für eine Portion */}
        {macros && (
          <Card className="mt-5 p-4">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-wide text-ink-3">
                  Pro Portion
                </p>
                <p className="num text-[24px] font-bold text-ink">
                  {Math.round(macros.kcal)} <span className="text-[14px] font-semibold text-ink-2">kcal</span>
                </p>
              </div>
              <span className="rounded-full bg-sage-soft px-2.5 py-1 text-[11px] font-semibold text-sage">
                berechnet aus Nährwerttabelle
              </span>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-2 border-t border-line pt-3">
              {[
                { label: 'Protein', val: macros.protein, color: MACRO_COLORS.protein },
                { label: 'Carbs', val: macros.carbs, color: MACRO_COLORS.carbs },
                { label: 'Fett', val: macros.fat, color: MACRO_COLORS.fat },
                { label: 'Ballastst.', val: macros.fiber, color: MACRO_COLORS.fiber },
              ].map((m) => (
                <div key={m.label} className="rounded-xl bg-card-2 px-2.5 py-2 text-center">
                  <span
                    className="mx-auto mb-1 block h-1 w-6 rounded-full"
                    style={{ background: m.color }}
                  />
                  <p className="num text-[15px] font-bold text-ink">
                    {Math.round(m.val)} g
                  </p>
                  <p className="text-[11px] text-ink-3">{m.label}</p>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Zutaten + Portionen-Stepper */}
        <SectionTitle
          action={
            <div className="flex items-center gap-2 rounded-full border border-line bg-card px-2 py-1">
              <button
                type="button"
                aria-label="Portionen verringern"
                onClick={() => setPortions((p) => Math.max(1, p - 1))}
                className="tap grid size-7 place-items-center rounded-full bg-card-2 text-ink"
              >
                <Minus className="size-3.5" />
              </button>
              <span className="num min-w-[4.5rem] text-center text-[13px] font-bold">
                {portions} {portions === 1 ? 'Portion' : 'Portionen'}
              </span>
              <button
                type="button"
                aria-label="Portionen erhöhen"
                onClick={() => setPortions((p) => Math.min(12, p + 1))}
                className="tap grid size-7 place-items-center rounded-full bg-card-2 text-ink"
              >
                <Plus className="size-3.5" />
              </button>
            </div>
          }
        >
          Zutaten
        </SectionTitle>

        {showDampingHint && (
          <div className="mb-3 flex items-center gap-2 rounded-2xl bg-sage-soft/70 px-3.5 py-2.5 text-[12px] font-medium text-sage">
            <Info className="size-4 shrink-0" />
            <span>
              {portions > basePortions
                ? `Gewürze werden nicht stur mal ${scaleRatioText} gerechnet.`
                : 'Gewürze werden beim Runterskalieren behutsam angepasst.'}
            </span>
          </div>
        )}

        <div className="space-y-2">{mainIngredients.map(renderIngredientRow)}</div>

        {stapleIngredients.length > 0 && (
          <div className="mt-5">
            <p className="mb-2 text-[13px] font-semibold text-ink-3">Aus dem Gewürzregal</p>
            <div className="space-y-2">{stapleIngredients.map(renderIngredientRow)}</div>
          </div>
        )}

        {/* Was kostet das? */}
        <SectionTitle>Was kostet das?</SectionTitle>
        <Card className="space-y-4 p-4">
          {availableStores.length > 0 && (
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
              <Chip
                tone="sage"
                active={!costStore}
                onClick={() => setCostStore(undefined)}
                className="h-8 px-3 text-[12px]"
              >
                Alle Märkte
              </Chip>
              {availableStores.map((st) => (
                <Chip
                  key={st}
                  tone="sage"
                  active={costStore?.toLowerCase() === st.toLowerCase()}
                  onClick={() => setCostStore(st)}
                  className="h-8 px-3 text-[12px]"
                >
                  {st}
                </Chip>
              ))}
            </div>
          )}

          {!cost ? (
            <div className="space-y-2">
              <Skeleton className="h-8 w-52" />
              <Skeleton className="h-4 w-64" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : (
            <>
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="num text-[22px] font-bold text-ink">
                    Einkauf: {euro(cost.shopTotal)}
                  </p>
                  <p className="num text-[14px] font-semibold text-ink-2">
                    ca. {euro(cost.portionCost)} pro Portion
                  </p>
                </div>
                <div className="mt-1.5 space-y-0.5 text-[12px] text-ink-3">
                  {cost.pantryValue > 0 && (
                    <p className="num">Aus dem Vorrat: hätte {euro(cost.pantryValue)} gekostet</p>
                  )}
                  {cost.savings > 0 && (
                    <p className="num font-semibold text-sage">
                      Durch Angebote gespart: {euro(cost.savings)}
                    </p>
                  )}
                  {cost.unknownCount > 0 && (
                    <p className="num font-medium text-amber">
                      {cost.unknownCount} {cost.unknownCount === 1 ? 'Zutat' : 'Zutaten'} ohne Preis
                    </p>
                  )}
                  <p>Preise ohne Angebot sind Schätzungen</p>
                </div>
              </div>

              <div className="divide-y divide-line border-t border-line">
                {cost.lines
                  .filter((l) => l.source !== 'regal')
                  .map((line, idx) => (
                    <div key={`${line.name}-${idx}`} className="py-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-semibold text-ink">{line.name}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
                            {line.source === 'vorrat' && (
                              <>
                                <span className="font-semibold text-sage">hast du</span>
                                {line.valueCost != null && line.valueCost > 0 && (
                                  <span className="num text-ink-3">
                                    hätte {euro(line.valueCost)} gekostet
                                  </span>
                                )}
                              </>
                            )}
                            {line.source === 'angebot' && (
                              <>
                                <span className="rounded-full bg-sage-soft px-2 py-0.5 text-[11px] font-semibold text-sage">
                                  {line.store ?? 'Angebot'}
                                </span>
                                {line.packLabel && (
                                  <span className="num text-ink-2">{line.packLabel}</span>
                                )}
                                {line.uncertain && (
                                  <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[11px] font-semibold text-amber">
                                    Bitte prüfen
                                  </span>
                                )}
                                {line.loyalty && (
                                  <span className="rounded-full bg-card-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2">
                                    Nur mit App
                                  </span>
                                )}
                              </>
                            )}
                            {line.source === 'schaetzung' && (
                              <span className="num text-ink-3">
                                {line.packLabel ?? 'Schätzung'}
                              </span>
                            )}
                            {line.source === 'unbekannt' && (
                              <span className="text-ink-3">Preis unbekannt</span>
                            )}
                          </div>
                          {line.otherStoreDeal && (
                            <p className="mt-1 text-[11px] font-medium text-terra">
                              Bei {line.otherStoreDeal.store ?? 'anderem Markt'} im Angebot:{' '}
                              <span className="num">{euro(line.otherStoreDeal.price)}</span>
                            </p>
                          )}
                        </div>

                        <div className="shrink-0 text-right">
                          {line.source === 'angebot' && (
                            <span className="num text-[14px] font-bold text-ink">
                              {euro(line.shopCost)}
                            </span>
                          )}
                          {line.source === 'schaetzung' && (
                            <span className="num text-[13px] font-medium text-ink-2">
                              ca. {euro(line.shopCost)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>

              <Button
                type="button"
                variant="sage"
                size="sm"
                icon={<ShoppingBasket className="size-4" />}
                onClick={() => void handleAddMissing()}
                className="w-full"
              >
                Fehlendes auf die Einkaufsliste
              </Button>
            </>
          )}
        </Card>

        {/* Schritte */}
        <SectionTitle>Zubereitung</SectionTitle>
        <ol className="space-y-3">
          {recipe.steps.map((step, idx) => (
            <li
              key={idx}
              className="flex gap-3.5 rounded-card border border-line bg-card p-4 shadow-card"
            >
              <span className="num grid size-7 shrink-0 place-items-center rounded-full bg-terra-soft text-[13px] font-bold text-terra">
                {idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] leading-relaxed text-ink">{step.text}</p>
                {step.timerSeconds != null && step.timerSeconds > 0 && (
                  <span className="num mt-2 inline-flex items-center gap-1 rounded-full bg-card-2 px-2.5 py-1 text-[12px] font-semibold text-ink-2">
                    <Clock className="size-3.5 text-terra" />
                    {formatClock(step.timerSeconds)}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>

        {/* Hab ich gegessen */}
        <div className="mt-6">
          <Button
            variant="sage"
            size="lg"
            className="w-full"
            icon={<UtensilsCrossed className="size-5" />}
            onClick={() => setEatenOpen(true)}
          >
            Hab ich gegessen
          </Button>
        </div>
      </Page>

      {/* Sticky Aktionsleiste über der BottomNav */}
      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+59px)] z-30 border-t border-line bg-bg/92 backdrop-blur-xl">
        <div className="mx-auto flex max-w-xl items-center gap-1.5 px-4 py-2.5">
          <Button
            variant="primary"
            size="md"
            className="flex-1 whitespace-nowrap px-4"
            icon={<Play className="size-4" />}
            onClick={() => navigate(`/kochen/modus/${recipe.id}?portionen=${portions}`)}
          >
            Kochen starten
          </Button>

          <IconButton
            label={liked ? 'Gefällt mir nicht mehr' : 'Gefällt mir'}
            aria-pressed={liked}
            onClick={handleToggleLike}
            className={cx(
              'size-10 shrink-0',
              liked && 'bg-terra-soft text-terra',
            )}
          >
            <Heart
              className="size-5"
              fill={liked ? 'currentColor' : 'none'}
            />
          </IconButton>

          <IconButton
            label={recipe.status === 'gespeichert' ? 'Gespeichert' : 'Rezept speichern'}
            onClick={handleSave}
            className={cx(
              'size-10 shrink-0',
              recipe.status === 'gespeichert' && 'bg-sage-soft text-sage',
            )}
          >
            <Bookmark
              className="size-5"
              fill={recipe.status === 'gespeichert' ? 'currentColor' : 'none'}
            />
          </IconButton>

          <IconButton
            label="Fehlendes auf Einkaufsliste"
            onClick={handleAddMissing}
            className="size-10 shrink-0"
          >
            <ShoppingBasket className="size-5" />
          </IconButton>

          <IconButton
            label="Nicht mein Ding"
            onClick={handleDiscard}
            className="size-10 shrink-0 text-berry"
          >
            <ThumbsDown className="size-5" />
          </IconButton>
        </div>
      </div>

      <SwapSheet
        open={swapIndex !== null}
        onClose={() => setSwapIndex(null)}
        recipeTitle={recipe.title}
        ingredient={swapIndex != null ? recipe.ingredients[swapIndex] ?? null : null}
        pantryNames={pantryNames}
        shelfNames={shelfNames}
        onSelect={handleSwapSelect}
      />

      <EatenSheet
        open={eatenOpen}
        onClose={() => setEatenOpen(false)}
        recipe={recipe}
        initialPortions={1}
      />
    </>
  )
}
