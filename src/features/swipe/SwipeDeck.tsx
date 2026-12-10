import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Heart, Undo2, X } from 'lucide-react'
import { db } from '../../db/db'
import { recordSwipe } from '../../ml/actions'
import { SWIPE_DECK, type SwipeDish } from '../../ml/swipeDeck'
import { CATEGORY_STYLE, RecipeHero } from '../../ui/RecipeCard'
import { cx } from '../../ui/kit'

export interface SwipeDeckProps {
  onDone: (likes: number) => void
  compact?: boolean
  onProgress?: (current: number, total: number) => void
}

const SWIPE_THRESHOLD = 100
const EXIT_DURATION_MS = 230

async function undoSwipeRecord(recipeTitle: string) {
  const rows = await db.interactions
    .where('type')
    .anyOf(['swipe_ja', 'swipe_nein'])
    .filter((r) => r.recipeTitle === recipeTitle)
    .toArray()
  rows.sort((a, b) => b.at - a.at || (b.id ?? 0) - (a.id ?? 0))
  const latest = rows[0]
  if (latest?.id == null) return
  const refId = latest.id
  await db.transaction('rw', db.interactions, db.embeddingQueue, db.embeddings, async () => {
    await db.interactions.delete(refId)
    await db.embeddingQueue.filter((j) => j.refType === 'swipe' && j.refId === refId).delete()
    await db.embeddings.where('[refType+refId]').equals(['swipe', refId]).delete()
  })
}

export function SwipeDeck({ onDone, compact = false, onProgress }: SwipeDeckProps) {
  const [index, setIndex] = useState(0)
  const [history, setHistory] = useState<{ dish: SwipeDish; liked: boolean }[]>([])
  const [drag, setDrag] = useState<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false })
  const [exitDir, setExitDir] = useState<'left' | 'right' | null>(null)
  const [undoing, setUndoing] = useState(false)

  const startPosRef = useRef<{ x: number; y: number } | null>(null)
  const dbChainRef = useRef<Promise<void>>(Promise.resolve())
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const total = SWIPE_DECK.length

  useEffect(() => {
    onProgress?.(Math.min(index + 1, total), total)
  }, [index, total, onProgress])

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current)
    }
  }, [])

  const currentDish = SWIPE_DECK[index]
  const nextDish = SWIPE_DECK[index + 1]

  const commitDecision = (liked: boolean) => {
    if (exitDir || undoing || !currentDish) return
    const dish = currentDish
    const nextHistory = [...history, { dish, liked }]
    const nextIndex = index + 1

    setExitDir(liked ? 'right' : 'left')
    setDrag({ x: 0, y: 0, active: false })
    startPosRef.current = null

    dbChainRef.current = dbChainRef.current.then(() => recordSwipe(dish, liked)).catch(() => {})

    if (exitTimerRef.current) clearTimeout(exitTimerRef.current)
    exitTimerRef.current = setTimeout(() => {
      setHistory(nextHistory)
      setIndex(nextIndex)
      setExitDir(null)
      if (nextIndex >= total) {
        onDone(nextHistory.filter((h) => h.liked).length)
      }
    }, EXIT_DURATION_MS)
  }

  const handleUndo = () => {
    if (history.length === 0 || exitDir || undoing) return
    const last = history[history.length - 1]
    setUndoing(true)
    setHistory((h) => h.slice(0, -1))
    setIndex((i) => Math.max(0, i - 1))
    setDrag({ x: 0, y: 0, active: false })
    startPosRef.current = null

    dbChainRef.current = dbChainRef.current
      .then(() => undoSwipeRecord(last.dish.title))
      .catch(() => {})
      .finally(() => setUndoing(false))
  }

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (exitDir || undoing || !currentDish) return
    e.currentTarget.setPointerCapture(e.pointerId)
    startPosRef.current = { x: e.clientX, y: e.clientY }
    setDrag({ x: 0, y: 0, active: true })
  }

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.active || !startPosRef.current) return
    const dx = e.clientX - startPosRef.current.x
    const dy = e.clientY - startPosRef.current.y
    setDrag({ x: dx, y: dy * 0.25, active: true })
  }

  const handlePointerEnd = () => {
    if (!drag.active) return
    startPosRef.current = null
    if (Math.abs(drag.x) >= SWIPE_THRESHOLD) {
      commitDecision(drag.x > 0)
    } else {
      setDrag({ x: 0, y: 0, active: false })
    }
  }

  const likeOpacity = exitDir === 'right' ? 1 : Math.min(1, Math.max(0, (drag.x - 16) / 84))
  const nopeOpacity = exitDir === 'left' ? 1 : Math.min(1, Math.max(0, (-drag.x - 16) / 84))

  const cardTransform =
    exitDir === 'right'
      ? 'translate3d(520px, 30px, 0) rotate(22deg)'
      : exitDir === 'left'
        ? 'translate3d(-520px, 30px, 0) rotate(-22deg)'
        : `translate3d(${drag.x}px, ${drag.y}px, 0) rotate(${Math.max(-18, Math.min(18, drag.x * 0.08))}deg)`

  const backScale = 0.95 + Math.min(1, Math.abs(drag.x) / 140) * 0.05
  const currentNum = Math.min(index + 1, total)

  const renderCardContent = (dish: SwipeDish) => {
    const categoryLabel = CATEGORY_STYLE[dish.category]?.label ?? 'Gericht'
    return (
      <>
        <RecipeHero recipe={dish} big={!compact} className={compact ? 'h-40 shrink-0' : 'h-56 shrink-0'} />
        <div className={cx('flex flex-1 flex-col justify-between', compact ? 'p-4' : 'p-5')}>
          <div>
            <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-ink-3">
              <span>{categoryLabel}</span>
              <span aria-hidden>·</span>
              <span className="text-ink-2">{dish.cuisine}</span>
            </div>
            <h2 className={cx('mt-1.5 leading-snug font-bold text-ink', compact ? 'text-[19px]' : 'text-[22px]')}>
              {dish.title}
            </h2>
            <p className={cx('mt-1.5 leading-relaxed text-ink-2', compact ? 'text-[14px]' : 'text-[15px]')}>
              {dish.description}
            </p>
          </div>
        </div>
      </>
    )
  }

  return (
    <div className="w-full select-none">
      {!onProgress && (
        <div className="mb-3 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-card-2">
            <div
              className="h-full rounded-full bg-terra transition-[width] duration-300"
              style={{ width: `${(currentNum / total) * 100}%` }}
            />
          </div>
          <span className="num text-[13px] font-bold text-ink-2">
            {currentNum} / {total}
          </span>
        </div>
      )}

      <div className={cx('relative w-full', compact ? 'h-[330px]' : 'h-[420px]')}>
        {nextDish && (
          <div
            className="pointer-events-none absolute inset-0 flex flex-col overflow-hidden rounded-card border border-line bg-card opacity-80 shadow-card transition-transform duration-200"
            style={{ transform: `scale(${backScale}) translateY(10px)` }}
          >
            {renderCardContent(nextDish)}
          </div>
        )}

        {currentDish && (
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            className="absolute inset-0 flex cursor-grab touch-none flex-col overflow-hidden rounded-card border border-line bg-card shadow-card active:cursor-grabbing"
            style={{
              transform: cardTransform,
              opacity: exitDir ? 0 : 1,
              transition: drag.active ? 'none' : 'transform 260ms var(--ease-spring), opacity 220ms ease-out',
            }}
          >
            {renderCardContent(currentDish)}

            {likeOpacity > 0.02 && (
              <span
                className="pointer-events-none absolute top-5 left-5 -rotate-12 rounded-xl border-2 border-sage bg-sage-soft/95 px-3 py-1 text-[15px] font-extrabold tracking-wider text-sage uppercase"
                style={{ opacity: likeOpacity }}
              >
                MAG ICH
              </span>
            )}

            {nopeOpacity > 0.02 && (
              <span
                className="pointer-events-none absolute top-5 right-5 rotate-12 rounded-xl border-2 border-berry bg-card/95 px-3 py-1 text-[15px] font-extrabold tracking-wider text-berry uppercase"
                style={{ opacity: nopeOpacity }}
              >
                NÖ
              </span>
            )}
          </div>
        )}
      </div>

      <div className={cx('flex items-center justify-center gap-5', compact ? 'mt-5' : 'mt-6')}>
        <button
          type="button"
          aria-label="Nö"
          disabled={!currentDish || !!exitDir || undoing}
          onClick={() => commitDecision(false)}
          className={cx(
            'tap grid place-items-center rounded-full border border-berry/30 bg-card text-berry shadow-card disabled:opacity-40',
            compact ? 'size-14' : 'size-16',
          )}
        >
          <X className={compact ? 'size-6' : 'size-7'} strokeWidth={2.5} />
        </button>

        <button
          type="button"
          aria-label="Letzte Karte rückgängig"
          disabled={history.length === 0 || !!exitDir || undoing}
          onClick={handleUndo}
          className="tap grid size-11 place-items-center rounded-full bg-card-2 text-ink-2 disabled:opacity-40"
        >
          <Undo2 className="size-5" />
        </button>

        <button
          type="button"
          aria-label="Mag ich"
          disabled={!currentDish || !!exitDir || undoing}
          onClick={() => commitDecision(true)}
          className={cx(
            'tap grid place-items-center rounded-full border border-sage/30 bg-card text-sage shadow-card disabled:opacity-40',
            compact ? 'size-14' : 'size-16',
          )}
        >
          <Heart className={compact ? 'size-6' : 'size-7'} strokeWidth={2.3} />
        </button>
      </div>
    </div>
  )
}
