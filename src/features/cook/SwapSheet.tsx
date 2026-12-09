import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, RefreshCw } from 'lucide-react'
import { swapIngredient, type SwapOption } from '../../ai/tasks'
import type { RecipeIngredient } from '../../types'
import { Button, Sheet, Skeleton, aiErrorText, toast } from '../../ui/kit'
import { namesMatch } from './recipeService'

export interface SwapSheetProps {
  open: boolean
  onClose: () => void
  recipeTitle: string
  ingredient: RecipeIngredient | null
  pantryNames: string[]
  shelfNames: string[]
  onSelect: (option: SwapOption) => void | Promise<void>
}

export function SwapSheet({
  open,
  onClose,
  recipeTitle,
  ingredient,
  pantryNames,
  shelfNames,
  onSelect,
}: SwapSheetProps) {
  const [options, setOptions] = useState<SwapOption[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!ingredient) return
    setLoading(true)
    setError(null)
    try {
      const res = await swapIngredient(recipeTitle, ingredient, pantryNames)
      const enriched = res.options.map((opt) => ({
        ...opt,
        inPantry:
          opt.inPantry ||
          pantryNames.some((p) => namesMatch(opt.name, p)) ||
          shelfNames.some((s) => namesMatch(opt.name, s)),
      }))
      enriched.sort((a, b) => Number(Boolean(b.inPantry)) - Number(Boolean(a.inPantry)))
      setOptions(enriched)
    } catch (e) {
      const msg = aiErrorText(e)
      setError(msg)
      toast(msg, 'error')
    } finally {
      setLoading(false)
    }
  }, [ingredient, pantryNames, recipeTitle, shelfNames])

  useEffect(() => {
    if (!open || !ingredient) return
    setOptions([])
    load()
  }, [open, ingredient, load])

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={ingredient ? `${ingredient.name} tauschen` : 'Zutat tauschen'}
    >
      <div className="space-y-3 pt-2">
        {ingredient && (
          <p className="text-[13px] text-ink-3">
            Aktuell: <span className="font-semibold text-ink-2">{ingredient.display || `${Math.round(ingredient.grams)} g`}</span>
          </p>
        )}

        {loading && (
          <div className="space-y-2.5">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-line bg-card p-4 text-center">
            <p className="text-[14px] text-ink-2">{error}</p>
            <Button
              variant="soft"
              size="sm"
              className="mt-3"
              icon={<RefreshCw className="size-4" />}
              onClick={load}
            >
              Nochmal versuchen
            </Button>
          </div>
        )}

        {!loading && !error && options.length === 0 && (
          <div className="rounded-2xl border border-line bg-card p-4 text-center">
            <p className="text-[14px] text-ink-2">Keine passenden Alternativen gefunden.</p>
          </div>
        )}

        {!loading &&
          options.map((opt, idx) => (
            <button
              key={`${opt.name}-${idx}`}
              type="button"
              onClick={() => onSelect(opt)}
              className="tap flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-card p-4 text-left shadow-card"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-bold">{opt.name}</span>
                  {opt.inPantry && (
                    <span className="rounded-full bg-sage-soft px-2 py-0.5 text-[11px] font-semibold text-sage">
                      im Vorrat
                    </span>
                  )}
                </div>
                <p className="num mt-0.5 text-[13px] font-semibold text-ink-2">
                  {opt.display || `${Math.round(opt.grams)} g`}
                </p>
                {opt.note && <p className="mt-1 text-[12px] text-ink-3">{opt.note}</p>}
              </div>
              <ArrowRight className="size-4 shrink-0 text-ink-3" />
            </button>
          ))}
      </div>
    </Sheet>
  )
}
