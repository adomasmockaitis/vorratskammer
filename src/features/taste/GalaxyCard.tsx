import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { ArrowUpRight, Orbit, Sparkles, X } from 'lucide-react'
import { db } from '../../db/db'
import { vectorsByRef } from '../../ml/embeddings'
import { pca2 } from '../../ml/pca'
import { buildTasteModel, matchScores } from '../../ml/taste'
import type { Interaction, Recipe } from '../../types'
import { Button, Card, EmptyState, IconButton, Skeleton } from '../../ui/kit'
import { CATEGORY_STYLE } from '../../ui/RecipeCard'

type PointState = 'gekocht' | 'gespeichert' | 'verworfen' | 'vorschlag'

interface GalaxyPoint {
  recipe: Recipe & { id: number }
  state: PointState
  x: number
  y: number
  match?: number
}

interface GalaxyModel {
  points: GalaxyPoint[]
  tastePoint: { x: number; y: number } | null
  vectorCount: number
}

const SVG_SIZE = 320
const PAD = 28

const STATE_STYLE: Record<
  PointState,
  { label: string; color: string; radius: number; opacity: number; order: number }
> = {
  verworfen: { label: 'Übersprungen', color: 'var(--vk-ink-3)', radius: 4.5, opacity: 0.4, order: 0 },
  vorschlag: { label: 'Vorschlag', color: 'var(--vk-amber)', radius: 5, opacity: 0.85, order: 1 },
  gespeichert: { label: 'Gespeichert', color: 'var(--vk-sage)', radius: 5, opacity: 0.9, order: 2 },
  gekocht: { label: 'Gekocht', color: 'var(--vk-terra)', radius: 6.5, opacity: 0.95, order: 3 },
}

function resolvePointState(recipe: Recipe, interactions: Interaction[]): PointState {
  if (recipe.status === 'gekocht' || interactions.some((i) => i.type === 'gekocht')) return 'gekocht'
  if (
    recipe.status === 'gespeichert' ||
    interactions.some((i) => i.type === 'like' || i.type === 'gespeichert')
  ) {
    return 'gespeichert'
  }
  if (recipe.status === 'verworfen' || interactions.some((i) => i.type === 'skip')) return 'verworfen'
  return 'vorschlag'
}

export function GalaxyCard({ onModelLoaded }: { onModelLoaded?: (signals: number) => void }) {
  const navigate = useNavigate()
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [model, setModel] = useState<GalaxyModel>({ points: [], tastePoint: null, vectorCount: 0 })

  const revision = useLiveQuery(
    async () => {
      const [e, r, i, p] = await Promise.all([
        db.embeddings.count(),
        db.recipes.count(),
        db.interactions.count(),
        db.preferences.count(),
      ])
      return `${e}:${r}:${i}:${p}`
    },
    [],
  )

  useEffect(() => {
    let cancelled = false
    setLoading((prev) => (model.vectorCount === 0 ? true : prev))

    async function compute() {
      const [recipes, vecs, taste, interactions] = await Promise.all([
        db.recipes.toArray(),
        vectorsByRef('recipe'),
        buildTasteModel(),
        db.interactions.toArray(),
      ])
      if (cancelled) return

      onModelLoaded?.(taste?.signals ?? 0)

      const embeddedRecipes = recipes.filter(
        (r): r is Recipe & { id: number } => r.id != null && vecs.has(r.id),
      )

      if (embeddedRecipes.length < 3) {
        setModel({ points: [], tastePoint: null, vectorCount: embeddedRecipes.length })
        setLoading(false)
        return
      }

      const pca = pca2(embeddedRecipes.map((r) => vecs.get(r.id)!))
      if (!pca) {
        setModel({ points: [], tastePoint: null, vectorCount: embeddedRecipes.length })
        setLoading(false)
        return
      }

      const byRecipe = new Map<number, Interaction[]>()
      for (const it of interactions) {
        if (it.guest || it.recipeId == null) continue
        const list = byRecipe.get(it.recipeId)
        if (list) list.push(it)
        else byRecipe.set(it.recipeId, [it])
      }

      const scores =
        taste && taste.vector.length > 0
          ? matchScores(
              taste,
              embeddedRecipes.map((r) => r.id),
            )
          : new Map<number, number>()

      const rawPoints = embeddedRecipes.map((recipe) => {
        const [rx, ry] = pca.project(vecs.get(recipe.id)!)
        return {
          recipe,
          state: resolvePointState(recipe, byRecipe.get(recipe.id) ?? []),
          rx: Number.isFinite(rx) ? rx : 0,
          ry: Number.isFinite(ry) ? ry : 0,
          match: scores.get(recipe.id),
        }
      })

      let rawTaste: [number, number] | null = null
      if (taste && taste.vector.length > 0) {
        const [tx, ty] = pca.project(taste.vector)
        if (Number.isFinite(tx) && Number.isFinite(ty)) rawTaste = [tx, ty]
      }

      const allX = rawPoints.map((p) => p.rx).concat(rawTaste ? [rawTaste[0]] : [])
      const allY = rawPoints.map((p) => p.ry).concat(rawTaste ? [rawTaste[1]] : [])
      const minX = Math.min(...allX)
      const maxX = Math.max(...allX)
      const minY = Math.min(...allY)
      const maxY = Math.max(...allY)
      const spanX = maxX - minX
      const spanY = maxY - minY
      const drawSpan = SVG_SIZE - PAD * 2

      const mapX = (v: number) => (spanX === 0 ? SVG_SIZE / 2 : PAD + ((v - minX) / spanX) * drawSpan)
      const mapY = (v: number) => (spanY === 0 ? SVG_SIZE / 2 : PAD + ((maxY - v) / spanY) * drawSpan)

      const points: GalaxyPoint[] = rawPoints
        .map((p) => ({
          recipe: p.recipe,
          state: p.state,
          x: mapX(p.rx),
          y: mapY(p.ry),
          match: p.match,
        }))
        .sort((a, b) => STATE_STYLE[a.state].order - STATE_STYLE[b.state].order)

      const tastePoint = rawTaste ? { x: mapX(rawTaste[0]), y: mapY(rawTaste[1]) } : null

      setModel({ points, tastePoint, vectorCount: embeddedRecipes.length })
      setLoading(false)
    }

    void compute()
    return () => {
      cancelled = true
    }
  }, [revision])

  const selectedPoint = model.points.find((p) => p.recipe.id === selectedId) ?? null
  const sortedPoints = selectedId == null
    ? model.points
    : [
        ...model.points.filter((p) => p.recipe.id !== selectedId),
        ...model.points.filter((p) => p.recipe.id === selectedId),
      ]

  const centerRing = model.tastePoint ?? { x: SVG_SIZE / 2, y: SVG_SIZE / 2 }

  return (
    <Card className="animate-rise p-5 [animation-delay:60ms]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-bold">2D-Geschmacks-Galaxie</h2>
          <p className="mt-0.5 text-[12px] text-ink-3">Ähnliche Gerichte liegen nah beieinander</p>
        </div>
        {model.vectorCount >= 3 && (
          <span className="num rounded-full bg-card-2 px-2.5 py-1 text-[12px] font-semibold text-ink-2">
            {model.points.length} Rezepte
          </span>
        )}
      </div>

      {loading ? (
        <Skeleton className="mt-3 aspect-square w-full rounded-2xl" />
      ) : model.vectorCount < 3 ? (
        <EmptyState
          icon={<Orbit className="size-7" />}
          title="Noch keine Galaxie"
          text="Die Galaxie füllt sich, sobald ein paar Rezepte eingebettet sind."
        />
      ) : (
        <>
          <div className="mt-3">
            <svg
              viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
              className="aspect-square w-full select-none"
              role="img"
              aria-label="2D-Geschmacks-Galaxie"
            >
              <rect
                x={1}
                y={1}
                width={SVG_SIZE - 2}
                height={SVG_SIZE - 2}
                rx={18}
                fill="var(--vk-card-2)"
                fillOpacity={0.55}
                stroke="var(--vk-line)"
                strokeWidth={1}
                onClick={() => setSelectedId(null)}
              />

              <line
                x1={SVG_SIZE / 2}
                y1={14}
                x2={SVG_SIZE / 2}
                y2={SVG_SIZE - 14}
                stroke="var(--vk-line)"
                strokeDasharray="3 4"
                strokeOpacity={0.7}
                pointerEvents="none"
              />
              <line
                x1={14}
                y1={SVG_SIZE / 2}
                x2={SVG_SIZE - 14}
                y2={SVG_SIZE / 2}
                stroke="var(--vk-line)"
                strokeDasharray="3 4"
                strokeOpacity={0.7}
                pointerEvents="none"
              />

              {[48, 96].map((r) => (
                <circle
                  key={r}
                  cx={centerRing.x}
                  cy={centerRing.y}
                  r={r}
                  fill="none"
                  stroke="var(--vk-line)"
                  strokeOpacity={0.65}
                  strokeDasharray="2 4"
                  pointerEvents="none"
                />
              ))}

              {sortedPoints.map((p) => {
                const st = STATE_STYLE[p.state]
                const isSelected = p.recipe.id === selectedId
                return (
                  <g
                    key={p.recipe.id}
                    className="cursor-pointer"
                    onClick={() => setSelectedId((cur) => (cur === p.recipe.id ? null : p.recipe.id))}
                  >
                    <circle cx={p.x} cy={p.y} r={14} fill="transparent" />
                    {isSelected && (
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={st.radius + 4}
                        fill="none"
                        stroke="var(--vk-ink)"
                        strokeWidth={1.75}
                      />
                    )}
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={st.radius}
                      fill={st.color}
                      fillOpacity={isSelected ? 1 : st.opacity}
                      stroke="var(--vk-card)"
                      strokeWidth={1.25}
                    />
                  </g>
                )
              })}

              {model.tastePoint && (
                <g pointerEvents="none">
                  <circle
                    cx={model.tastePoint.x}
                    cy={model.tastePoint.y}
                    r={11}
                    fill="var(--vk-terra)"
                    fillOpacity={0.14}
                    stroke="var(--vk-terra)"
                    strokeWidth={1.75}
                  />
                  <line
                    x1={model.tastePoint.x - 10}
                    y1={model.tastePoint.y}
                    x2={model.tastePoint.x + 10}
                    y2={model.tastePoint.y}
                    stroke="var(--vk-terra)"
                    strokeWidth={1.5}
                  />
                  <line
                    x1={model.tastePoint.x}
                    y1={model.tastePoint.y - 10}
                    x2={model.tastePoint.x}
                    y2={model.tastePoint.y + 10}
                    stroke="var(--vk-terra)"
                    strokeWidth={1.5}
                  />
                  <circle cx={model.tastePoint.x} cy={model.tastePoint.y} r={3} fill="var(--vk-terra)" />
                  <text
                    x={model.tastePoint.x + (model.tastePoint.x > SVG_SIZE - 44 ? -15 : 14)}
                    y={model.tastePoint.y + (model.tastePoint.y < 30 ? 15 : -11)}
                    textAnchor={model.tastePoint.x > SVG_SIZE - 44 ? 'end' : 'start'}
                    fill="var(--vk-terra)"
                    fontSize={11}
                    fontWeight={700}
                  >
                    Du
                  </text>
                </g>
              )}
            </svg>
          </div>

          {selectedPoint && (
            <div className="animate-rise mt-3 flex items-center justify-between gap-3 rounded-2xl border border-line bg-bg p-3.5">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-bold text-ink">{selectedPoint.recipe.title}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
                  <span>{CATEGORY_STYLE[selectedPoint.recipe.category]?.label ?? 'Gericht'}</span>
                  {selectedPoint.match != null && (
                    <span className="num inline-flex items-center gap-1 rounded-full bg-terra-soft px-2 py-0.5 font-semibold text-terra">
                      <Sparkles className="size-3" />
                      {selectedPoint.match} % Match
                    </span>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  size="sm"
                  variant="primary"
                  icon={<ArrowUpRight className="size-3.5" />}
                  onClick={() => navigate(`/kochen/rezept/${selectedPoint.recipe.id}`)}
                >
                  Öffnen
                </Button>
                <IconButton label="Auswahl schließen" onClick={() => setSelectedId(null)} className="size-9">
                  <X className="size-4" />
                </IconButton>
              </div>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-ink-2">
            {(['gekocht', 'gespeichert', 'vorschlag', 'verworfen'] as PointState[]).map((key) => {
              const st = STATE_STYLE[key]
              return (
                <span key={key} className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block size-2.5 rounded-full"
                    style={{ background: st.color, opacity: st.opacity }}
                  />
                  {st.label}
                </span>
              )
            })}
            <span className="inline-flex items-center gap-1.5 font-semibold text-terra">
              <span className="inline-block size-2.5 rounded-full border-2 border-terra bg-terra-soft" />
              Du
            </span>
          </div>
        </>
      )}
    </Card>
  )
}
