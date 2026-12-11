import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { BookOpen, ChevronRight, Clock, Minus, Plus, Search, Sparkles, X } from 'lucide-react'
import { db } from '../../db/db'
import { computeRecipeCost, euro } from '../../lib/recipeCost'
import type { DealGoal, Recipe } from '../../types'
import { Button, Card, Chip, EmptyState, Sheet, Skeleton, aiErrorText, inputClass, toast } from '../../ui/kit'
import { generateDealRecipesAndStore } from '../cook/recipeService'
import { useCostContext, useRecipeCost } from '../cook/useRecipeCost'

const GOAL_OPTIONS: { id: DealGoal; label: string }[] = [
  { id: 'sparen', label: 'Sparen' },
  { id: 'protein', label: 'Proteinreich' },
  { id: 'schnell', label: 'Schnell' },
  { id: 'vorrat', label: 'Vorrat zuerst' },
]

function recipeDetailUrl(id: number, store?: string): string {
  return store ? `/kochen/rezept/${id}?store=${encodeURIComponent(store)}` : `/kochen/rezept/${id}`
}

function DealRecipeResultRow({
  recipe,
  store,
  onOpen,
}: {
  recipe: Recipe
  store?: string
  onOpen: () => void
}) {
  const cost = useRecipeCost(recipe, { store })

  return (
    <button
      type="button"
      onClick={onOpen}
      className="tap flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-bg/70 px-3.5 py-3 text-left"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-bold text-ink">{recipe.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-ink-2">
          <span className="inline-flex items-center gap-1 text-ink-3">
            <Clock className="size-3.5" />
            <span className="num font-semibold text-ink-2">{recipe.timeMinutes} min</span>
          </span>
          {cost && (
            <span className="num">
              {cost.shopTotal === 0
                ? 'Alles da – kostet nichts extra'
                : `Einkauf ${euro(cost.shopTotal)} · ca. ${euro(cost.portionCost)}/Portion`}
            </span>
          )}
          {cost && cost.savings > 0 && (
            <span className="num font-semibold text-sage">spart {euro(cost.savings)}</span>
          )}
        </div>
      </div>
      <ChevronRight className="size-4 shrink-0 text-ink-3" />
    </button>
  )
}

export function DealRecipesCard({ stores }: { stores: string[] }) {
  const navigate = useNavigate()
  const [selectedStore, setSelectedStore] = useState<string | undefined>(undefined)
  const [goals, setGoals] = useState<DealGoal[]>(['sparen'])
  const [portions, setPortions] = useState(2)
  const [loading, setLoading] = useState(false)
  const [generatedIds, setGeneratedIds] = useState<number[]>([])
  const [checkOpen, setCheckOpen] = useState(false)
  const [checkQuery, setCheckQuery] = useState('')

  const activeStore = useMemo(() => {
    if (!selectedStore) return undefined
    return stores.find((s) => s.toLowerCase() === selectedStore.toLowerCase())
  }, [selectedStore, stores])

  const generatedRecipes = useLiveQuery(async () => {
    if (!generatedIds.length) return []
    const rows = await db.recipes.bulkGet(generatedIds)
    return rows.filter((r): r is Recipe => Boolean(r && r.status !== 'verworfen'))
  }, [generatedIds])

  const savedRecipes = useLiveQuery(async () => {
    if (!checkOpen) return []
    const rows = await db.recipes.where('status').anyOf(['gespeichert', 'gekocht']).toArray()
    return rows.sort((a, b) => b.createdAt - a.createdAt)
  }, [checkOpen])

  const checkCostCtx = useCostContext(activeStore)

  const checkRows = useMemo(() => {
    if (!checkOpen || !savedRecipes) return []
    const q = checkQuery.trim().toLowerCase()
    const filtered = q
      ? savedRecipes.filter(
          (r) =>
            r.title.toLowerCase().includes(q) ||
            (r.subtitle?.toLowerCase().includes(q) ?? false),
        )
      : savedRecipes
    return filtered.map((recipe) => ({
      recipe,
      cost: checkCostCtx ? computeRecipeCost(recipe, checkCostCtx) : undefined,
    }))
  }, [checkOpen, savedRecipes, checkQuery, checkCostCtx])

  function toggleGoal(goal: DealGoal) {
    setGoals((prev) => {
      if (prev.includes(goal)) {
        return prev.length > 1 ? prev.filter((g) => g !== goal) : prev
      }
      return [...prev, goal]
    })
  }

  async function handleGenerate() {
    if (loading) return
    setLoading(true)
    try {
      const effectiveGoals: DealGoal[] = goals.length ? goals : ['sparen']
      const { ids } = await generateDealRecipesAndStore({
        store: activeStore,
        goals: effectiveGoals,
        portions,
      })
      setGeneratedIds(ids)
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
    <>
      <Card className="space-y-4 border-terra/20 p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-terra-soft text-terra">
            <Sparkles className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[17px] leading-snug font-bold text-ink">Was koch ich mit den Angeboten?</h2>
            <p className="text-[13px] text-ink-3">Kombiniert aktive Deals mit deinem Vorrat.</p>
          </div>
        </div>

        {stores.length > 0 && (
          <div>
            <p className="mb-1.5 text-[12px] font-semibold text-ink-2">Markt</p>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
              <Chip
                tone="terra"
                active={!activeStore}
                onClick={() => setSelectedStore(undefined)}
                className="h-8 px-3 text-[12px]"
              >
                Alle Märkte
              </Chip>
              {stores.map((store) => (
                <Chip
                  key={store}
                  tone="terra"
                  active={activeStore?.toLowerCase() === store.toLowerCase()}
                  onClick={() => setSelectedStore(store)}
                  className="h-8 px-3 text-[12px]"
                >
                  {store}
                </Chip>
              ))}
            </div>
          </div>
        )}

        <div>
          <p className="mb-1.5 text-[12px] font-semibold text-ink-2">Ziele</p>
          <div className="flex flex-wrap gap-1.5">
            {GOAL_OPTIONS.map((g) => (
              <Chip
                key={g.id}
                tone="sage"
                active={goals.includes(g.id)}
                onClick={() => toggleGoal(g.id)}
                className="h-8 px-3 text-[12px]"
              >
                {g.label}
              </Chip>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] font-semibold text-ink-2">Portionen</span>
          <div className="inline-flex items-center gap-2.5 rounded-2xl border border-line bg-bg px-2.5 py-1">
            <button
              type="button"
              aria-label="Portionen verringern"
              onClick={() => setPortions((p) => Math.max(1, p - 1))}
              className="tap grid size-7 place-items-center rounded-full bg-card-2 text-ink"
            >
              <Minus className="size-3.5" />
            </button>
            <span className="num min-w-[1.5rem] text-center text-[15px] font-bold">{portions}</span>
            <button
              type="button"
              aria-label="Portionen erhöhen"
              onClick={() => setPortions((p) => Math.min(12, p + 1))}
              className="tap grid size-7 place-items-center rounded-full bg-card-2 text-ink"
            >
              <Plus className="size-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            loading={loading}
            icon={<Sparkles className="size-4" />}
            onClick={() => void handleGenerate()}
            className="flex-1"
          >
            Rezepte vorschlagen
          </Button>
          <Button
            type="button"
            variant="soft"
            size="sm"
            icon={<BookOpen className="size-4" />}
            onClick={() => setCheckOpen(true)}
          >
            Eigenes Rezept checken
          </Button>
        </div>

        {loading && (
          <div className="space-y-2 border-t border-line pt-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        )}

        {!loading && generatedRecipes && generatedRecipes.length > 0 && (
          <div className="space-y-2 border-t border-line pt-3">
            {generatedRecipes.map((r) => (
              <DealRecipeResultRow
                key={r.id ?? r.title}
                recipe={r}
                store={activeStore}
                onOpen={() => r.id != null && navigate(recipeDetailUrl(r.id, activeStore))}
              />
            ))}
          </div>
        )}
      </Card>

      <Sheet
        open={checkOpen}
        onClose={() => setCheckOpen(false)}
        title={activeStore ? `Rezept checken (${activeStore})` : 'Eigenes Rezept checken'}
      >
        <div className="space-y-3 pb-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-3" />
            <input
              type="text"
              value={checkQuery}
              onChange={(e) => setCheckQuery(e.target.value)}
              placeholder="Gespeicherte Rezepte durchsuchen …"
              className={`${inputClass} pl-10 pr-10`}
            />
            {checkQuery && (
              <button
                type="button"
                aria-label="Suche leeren"
                onClick={() => setCheckQuery('')}
                className="tap absolute top-1/2 right-2.5 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:bg-card-2"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          {savedRecipes === undefined ? (
            <div className="space-y-2">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : checkRows.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="size-6" />}
              title={savedRecipes.length === 0 ? 'Noch keine Rezepte im Kochbuch' : 'Nichts gefunden'}
              text={
                savedRecipes.length === 0
                  ? 'Speichere oder koche erst ein Rezept, dann kannst du hier den Einkaufspreis checken.'
                  : 'Probier einen anderen Suchbegriff.'
              }
            />
          ) : (
            <div className="space-y-2">
              {checkRows.map(({ recipe, cost }) => (
                <button
                  key={recipe.id ?? recipe.title}
                  type="button"
                  onClick={() => {
                    if (recipe.id == null) return
                    setCheckOpen(false)
                    navigate(recipeDetailUrl(recipe.id, activeStore))
                  }}
                  className="tap flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-card px-3.5 py-3 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-bold text-ink">{recipe.title}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-ink-2">
                      <span className="num text-ink-3">{recipe.timeMinutes} min</span>
                      {cost ? (
                        <span className="num font-semibold text-ink">
                          {cost.shopTotal === 0
                            ? 'Alles da'
                            : `Einkauf ${euro(cost.shopTotal)}`}
                        </span>
                      ) : (
                        <span className="text-ink-3">rechne …</span>
                      )}
                      {cost && cost.savings > 0 && (
                        <span className="num font-semibold text-sage">spart {euro(cost.savings)}</span>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-ink-3" />
                </button>
              ))}
            </div>
          )}
        </div>
      </Sheet>
    </>
  )
}
