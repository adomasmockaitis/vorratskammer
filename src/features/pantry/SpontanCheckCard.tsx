import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, Flame, ShoppingBag, ShoppingCart } from 'lucide-react'
import { spontanCheck, type SpontanDish } from '../../ai/tasks'
import { CATEGORY_STYLE } from '../../ui/RecipeCard'
import { Button, Card, Chip, Skeleton, aiErrorText, cx, inputClass, toast } from '../../ui/kit'
import { loadKitchenContext, loadRecentSpontan, parseProductInput, saveRecentSpontan } from './dealService'
import { addToShoppingList } from './pantryService'

export function SpontanCheckCard() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [recents, setRecents] = useState<string[]>(() => loadRecentSpontan())
  const [dishes, setDishes] = useState<SpontanDish[]>([])
  const [loading, setLoading] = useState(false)
  const [addingToList, setAddingToList] = useState(false)

  const products = useMemo(() => parseProductInput(query), [query])
  const selectedLower = useMemo(() => new Set(products.map((p) => p.toLowerCase())), [products])

  function toggleRecentChip(chip: string) {
    const key = chip.toLowerCase()
    const next = selectedLower.has(key)
      ? products.filter((p) => p.toLowerCase() !== key)
      : [...products, chip]
    setQuery(next.join(', '))
  }

  async function handleCheck(e: FormEvent) {
    e.preventDefault()
    if (!products.length) return

    setLoading(true)
    try {
      const ctx = await loadKitchenContext()
      const res = await spontanCheck(
        products,
        ctx.pantryNames,
        ctx.shelfNames,
        ctx.applianceLabels,
        ctx.dislikes,
      )
      setDishes(res.dishes)
      setRecents(saveRecentSpontan(products))
      if (!res.dishes.length) {
        toast('Keine passenden Gerichte gefunden – probier andere Produkte.', 'info')
      }
    } catch (err) {
      toast(aiErrorText(err), 'error')
    } finally {
      setLoading(false)
    }
  }

  async function handleAddProductsToShopping() {
    if (!products.length) return
    setAddingToList(true)
    try {
      let added = 0
      for (const product of products) {
        const res = await addToShoppingList(product)
        if (res === 'added') added++
      }
      if (added === 0) {
        toast('Steht schon auf der Einkaufsliste', 'info')
      } else if (added === 1) {
        toast('Auf die Einkaufsliste gesetzt')
      } else {
        toast(`${added} Produkte auf die Einkaufsliste gesetzt`)
      }
    } finally {
      setAddingToList(false)
    }
  }

  return (
    <Card className="border-sage/30 p-4">
      <div className="mb-3 flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sage-soft text-sage">
          <ShoppingCart className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[17px] leading-snug font-bold text-ink">Im Laden?</h2>
          <p className="text-[13px] text-ink-3">Kurz prüfen, was mit deinem Vorrat geht.</p>
        </div>
      </div>

      <form onSubmit={handleCheck} className="space-y-3">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="1–2 Produkte, z. B. Halloumi, Spinat"
          className={cx(inputClass, 'focus:border-sage')}
        />

        {recents.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {recents.map((item) => (
              <Chip
                key={item}
                tone="sage"
                active={selectedLower.has(item.toLowerCase())}
                onClick={() => toggleRecentChip(item)}
                className="h-8 px-3 text-[12px]"
              >
                {item}
              </Chip>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            variant="sage"
            size="sm"
            loading={loading}
            disabled={!products.length}
            className="flex-1"
          >
            Was geht damit?
          </Button>
          <Button
            type="button"
            variant="soft"
            size="sm"
            loading={addingToList}
            disabled={!products.length}
            icon={<ShoppingBag className="size-4" />}
            onClick={() => void handleAddProductsToShopping()}
          >
            Auf Einkaufsliste
          </Button>
        </div>
      </form>

      {loading && (
        <div className="mt-4 space-y-2.5">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}

      {!loading && dishes.length > 0 && (
        <div className="mt-4 space-y-2.5 border-t border-line pt-3">
          {dishes.map((dish, idx) => {
            const st = CATEGORY_STYLE[dish.category] ?? CATEGORY_STYLE.sonstiges
            const CatIcon = st.icon
            const hasMissing = dish.missing.length > 0

            return (
              <Card key={`${dish.title}-${idx}`} className="bg-card-2/50 p-3.5 shadow-none">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-xl"
                      style={{
                        background: `linear-gradient(135deg, ${st.from}, ${st.to})`,
                        color: st.ink,
                      }}
                      title={st.label}
                    >
                      <CatIcon className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-[15px] leading-snug font-bold text-ink">{dish.title}</h3>
                      <div className="mt-0.5 flex items-center gap-2 text-[12px] text-ink-3">
                        <span className="font-medium text-ink-2">{st.label}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5" />
                          <span className="num font-semibold">{dish.timeMinutes} min</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<Flame className="size-3.5" />}
                    onClick={() => navigate(`/kochen?craving=${encodeURIComponent(dish.title)}`)}
                    className="shrink-0"
                  >
                    Kochen
                  </Button>
                </div>

                {dish.why && <p className="mt-2 text-[13px] leading-snug text-ink-2">{dish.why}</p>}

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {dish.uses.length > 0 && (
                    <span className="rounded-full bg-sage-soft px-2.5 py-0.5 text-[12px] font-medium text-sage">
                      nutzt: {dish.uses.join(', ')}
                    </span>
                  )}
                  {hasMissing ? (
                    <span className="rounded-full bg-amber-soft px-2.5 py-0.5 text-[12px] font-medium text-amber">
                      fehlt noch: {dish.missing.join(', ')}
                    </span>
                  ) : (
                    <span className="rounded-full bg-sage-soft px-2.5 py-0.5 text-[12px] font-medium text-sage">
                      nichts weiter nötig
                    </span>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </Card>
  )
}
