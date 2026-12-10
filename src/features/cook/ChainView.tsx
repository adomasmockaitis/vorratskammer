import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Recycle } from 'lucide-react'
import { db } from '../../db/db'
import { RecipeCard } from '../../ui/RecipeCard'
import { EmptyState, Sheet, Skeleton } from '../../ui/kit'

export interface ChainViewProps {
  chainId: string | null
  title?: string
  onClose: () => void
}

export function formatChainTitle(title: string | undefined, createdAt?: number): string {
  const clean = title?.trim()
  if (clean) return clean
  if (createdAt != null) {
    const dateLabel = new Date(createdAt).toLocaleDateString('de-DE', {
      day: '2-digit',
      month: '2-digit',
    })
    return `Zutaten-Kette · ${dateLabel}`
  }
  return 'Zutaten-Kette'
}

export function ChainView({ chainId, title, onClose }: ChainViewProps) {
  const navigate = useNavigate()

  const recipes = useLiveQuery(async () => {
    if (!chainId) return []
    const rows = await db.recipes
      .where('mode')
      .equals('kette')
      .filter((r) => r.chainId === chainId && r.status !== 'verworfen')
      .toArray()
    return rows.sort((a, b) => (a.chainDay ?? 0) - (b.chainDay ?? 0))
  }, [chainId])

  const displayTitle = formatChainTitle(title ?? recipes?.[0]?.chainTitle, recipes?.[0]?.createdAt)

  return (
    <Sheet open={Boolean(chainId)} onClose={onClose} title={displayTitle}>
      <div className="pt-2">
        {recipes === undefined ? (
          <div className="space-y-3">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
        ) : recipes.length === 0 ? (
          <EmptyState
            icon={<Recycle className="size-7" />}
            title="Keine Rezepte in dieser Kette"
            text="Die zugehörigen Tage wurden gelöscht oder verworfen."
          />
        ) : (
          <div className="space-y-0">
            {recipes.map((recipe, idx) => {
              const isLast = idx === recipes.length - 1
              return (
                <div key={recipe.id ?? `${recipe.title}-${idx}`} className="flex gap-3">
                  {/* Linke Zeitstrahl-Spalte: Punkt + senkrechte Linie */}
                  <div className="flex flex-col items-center pt-1.5">
                    <span className="size-3 shrink-0 rounded-full bg-terra ring-4 ring-terra-soft" />
                    {!isLast && <span className="mt-1.5 w-0.5 flex-1 bg-line" />}
                  </div>

                  {/* Rechte Inhalts-Spalte */}
                  <div className={isLast ? 'min-w-0 flex-1 pb-2' : 'min-w-0 flex-1 pb-6'}>
                    <p className="num mb-1.5 text-[12px] font-bold tracking-wide text-terra uppercase">
                      Tag {recipe.chainDay ?? idx + 1}
                    </p>
                    {recipe.why && (
                      <p className="mb-2.5 rounded-xl bg-sage-soft/70 px-3 py-1.5 text-[12px] font-medium text-sage">
                        verbraucht: {recipe.why}
                      </p>
                    )}
                    <RecipeCard
                      recipe={recipe}
                      index={idx}
                      onClick={() => {
                        if (recipe.id != null) {
                          onClose()
                          navigate(`/kochen/rezept/${recipe.id}`)
                        }
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </Sheet>
  )
}
