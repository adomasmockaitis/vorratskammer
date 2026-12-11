import { Euro } from 'lucide-react'
import { euro } from '../../lib/recipeCost'
import type { Recipe } from '../../types'
import { cx } from '../../ui/kit'
import { useRecipeCost } from './useRecipeCost'

export function RecipeCostLine({
  recipe,
  store,
  className,
}: {
  recipe: Pick<Recipe, 'ingredients' | 'basePortions' | 'mode' | 'store'>
  store?: string
  className?: string
}) {
  const effectiveStore = store ?? (recipe.mode === 'angebot' ? recipe.store : undefined)
  const cost = useRecipeCost(recipe, { store: effectiveStore })
  if (!cost) return null

  if (cost.shopTotal === 0) {
    return (
      <p className={cx('flex items-center gap-1 text-[12px] font-semibold text-sage', className)}>
        <Euro className="size-3.5 shrink-0" />
        <span>Alles da – kostet nichts extra</span>
      </p>
    )
  }

  return (
    <p className={cx('num flex items-center gap-1 text-[12px] text-ink-2', className)}>
      <Euro className="size-3.5 shrink-0 text-ink-3" />
      <span>
        ca. <b className="font-semibold text-ink">{euro(cost.portionCost)}</b>/Portion · Einkauf{' '}
        <b className="font-semibold text-ink">{euro(cost.shopTotal)}</b>
      </span>
    </p>
  )
}
