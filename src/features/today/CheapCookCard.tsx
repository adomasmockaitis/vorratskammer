import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Sparkles, Tag } from 'lucide-react'
import { db } from '../../db/db'
import { DAY_MS } from '../../lib/dates'
import { computeRecipeCost, euro } from '../../lib/recipeCost'
import { Button, Card, aiErrorText, toast } from '../../ui/kit'
import { generateDealRecipesAndStore } from '../cook/recipeService'
import { useCostContext } from '../cook/useRecipeCost'

export function CheapCookCard() {
  const navigate = useNavigate()
  const costCtx = useCostContext()
  const [generating, setGenerating] = useState(false)

  const candidates = useLiveQuery(async () => {
    const cutoff = Date.now() - 14 * DAY_MS
    const rows = await db.recipes.where('status').anyOf(['vorschlag', 'gespeichert']).toArray()
    return rows.filter((r) => !r.guest && r.createdAt >= cutoff)
  }, [])

  const topCheap = useMemo(() => {
    if (!costCtx || !costCtx.deals.length || !candidates?.length) return []
    return candidates
      .map((recipe) => ({
        recipe,
        cost: computeRecipeCost(recipe, costCtx),
      }))
      .sort((a, b) => a.cost.shopTotal - b.cost.shopTotal || a.cost.portionCost - b.cost.portionCost)
      .slice(0, 3)
  }, [costCtx, candidates])

  if (!costCtx) return null

  if (costCtx.deals.length === 0) {
    return (
      <Card
        onClick={() => navigate('/vorrat?tab=angebote')}
        className="flex items-center justify-between gap-3 border-sage/25 bg-sage-soft/45 p-4"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sage-soft text-sage">
            <Tag className="size-5" />
          </div>
          <p className="text-[13px] leading-snug font-semibold text-ink">
            Lad einen Prospekt hoch, dann zeig ich dir, was diese Woche günstig ist
          </p>
        </div>
        <ChevronRight className="size-4 shrink-0 text-ink-3" />
      </Card>
    )
  }

  async function handleGenerateCheap() {
    if (generating) return
    setGenerating(true)
    try {
      const { ids } = await generateDealRecipesAndStore({
        goals: ['sparen', 'vorrat'],
        portions: 2,
      })
      if (ids.length > 0) {
        toast('Neue Spar-Rezepte sind da')
      } else {
        toast('Keine neuen Rezepte bekommen – probier es gleich noch mal.', 'info')
      }
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setGenerating(false)
    }
  }

  return (
    <Card className="space-y-3 border-sage/30 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Tag className="size-4 text-sage" />
          <h3 className="text-[15px] font-bold text-ink">Günstig kochen diese Woche</h3>
        </div>
        <span className="num rounded-full bg-sage-soft px-2 py-0.5 text-[11px] font-bold text-sage">
          {costCtx.deals.length} Deals
        </span>
      </div>

      {topCheap.length > 0 ? (
        <div className="divide-y divide-line">
          {topCheap.map(({ recipe, cost }) => {
            const url =
              recipe.id != null
                ? recipe.mode === 'angebot' && recipe.store
                  ? `/kochen/rezept/${recipe.id}?store=${encodeURIComponent(recipe.store)}`
                  : `/kochen/rezept/${recipe.id}`
                : null
            return (
              <button
                key={recipe.id ?? recipe.title}
                type="button"
                onClick={() => url && navigate(url)}
                className="tap flex w-full items-center justify-between gap-3 py-2.5 text-left first:pt-0.5 last:pb-0.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-bold text-ink">{recipe.title}</p>
                  <p className="num mt-0.5 text-[12px] text-ink-2">
                    Einkauf {euro(cost.shopTotal)} · ca. {euro(cost.portionCost)}/Portion
                  </p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-ink-3" />
              </button>
            )
          })}
        </div>
      ) : (
        <p className="text-[13px] text-ink-3">
          Lass dir passende Rezepte aus deinen aktuellen Angeboten vorschlagen.
        </p>
      )}

      <Button
        type="button"
        variant="sage"
        size="sm"
        loading={generating}
        icon={<Sparkles className="size-4" />}
        onClick={() => void handleGenerateCheap()}
        className="w-full"
      >
        Neue Spar-Rezepte
      </Button>
    </Card>
  )
}
