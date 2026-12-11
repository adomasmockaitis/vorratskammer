import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { computeRecipeCost, loadCostContext, type CostContext, type RecipeCost } from '../../lib/recipeCost'
import type { Recipe } from '../../types'

/** Live-Kostenkontext (Vorrat, Regal, aktive Angebote, Bon-Preise). Aktualisiert sich bei DB-Änderungen. */
export function useCostContext(store?: string): CostContext | undefined {
  return useLiveQuery(() => loadCostContext(store), [store])
}

/** Kosten eines Rezepts, live. undefined solange geladen wird. */
export function useRecipeCost(
  recipe: Pick<Recipe, 'ingredients' | 'basePortions'> | undefined,
  opts: { store?: string; portions?: number } = {},
): RecipeCost | undefined {
  const ctx = useCostContext(opts.store)
  return useMemo(
    () => (recipe && ctx ? computeRecipeCost(recipe, ctx, opts.portions ?? recipe.basePortions) : undefined),
    [recipe, ctx, opts.portions],
  )
}
