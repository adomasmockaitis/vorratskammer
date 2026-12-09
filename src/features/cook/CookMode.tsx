import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Check,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Timer,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { useProfile } from '../../app/useProfile'
import { db } from '../../db/db'
import { scaleIngredients, toolsFromProfile } from '../../lib/scaler'
import { findTimers, formatClock } from '../../lib/timers'
import { useWakeLock } from '../../lib/wakeLock'
import {
  Button,
  EmptyState,
  IconButton,
  Sheet,
  Skeleton,
  cx,
} from '../../ui/kit'
import { EatenSheet } from './EatenSheet'

interface RunningTimer {
  id: string
  label: string
  endsAt: number
  done: boolean
  alerted: boolean
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const now = ctx.currentTime
    ;[0, 0.22, 0.44].forEach((offset) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(880, now + offset)
      gain.gain.setValueAtTime(0.001, now + offset)
      gain.gain.exponentialRampToValueAtTime(0.22, now + offset + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + offset)
      osc.stop(now + offset + 0.17)
    })
    setTimeout(() => {
      ctx.close().catch(() => {})
    }, 900)
  } catch {
    /* WebAudio nicht verfügbar */
  }
}

export default function CookMode() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const profile = useProfile()
  useWakeLock(true)

  const recipeId = Number(id)
  const state = useLiveQuery(async () => {
    if (!Number.isFinite(recipeId) || recipeId <= 0) return { ready: true as const, recipe: undefined }
    const recipe = await db.recipes.get(recipeId)
    return { ready: true as const, recipe }
  }, [recipeId])

  const recipe = state?.recipe
  const paramPortions = Number(searchParams.get('portionen'))

  const [stepIdx, setStepIdx] = useState(0)
  const [finished, setFinished] = useState(false)
  const [ingredientsOpen, setIngredientsOpen] = useState(false)
  const [checkedIngs, setCheckedIngs] = useState<Record<number, boolean>>({})
  const [eatenOpen, setEatenOpen] = useState(false)

  const [timers, setTimers] = useState<RunningTimer[]>([])
  const [nowMs, setNowMs] = useState(() => Date.now())

  const swipeStart = useRef<{ x: number; y: number } | null>(null)

  const portions = useMemo(() => {
    if (Number.isFinite(paramPortions) && paramPortions > 0) return paramPortions
    return recipe?.basePortions || 2
  }, [paramPortions, recipe?.basePortions])

  const tools = useMemo(
    () => toolsFromProfile(profile?.measuringTools ?? []),
    [profile?.measuringTools],
  )

  const scaled = useMemo(() => {
    if (!recipe) return []
    return scaleIngredients(recipe.ingredients, recipe.basePortions || 1, portions, tools)
  }, [recipe, portions, tools])

  useEffect(() => {
    if (timers.length === 0) return
    const interval = setInterval(() => {
      const current = Date.now()
      setNowMs(current)
      setTimers((prev) => {
        let changed = false
        const next = prev.map((t) => {
          if (!t.done && current >= t.endsAt) {
            changed = true
            return { ...t, done: true }
          }
          return t
        })
        return changed ? next : prev
      })
    }, 250)
    return () => clearInterval(interval)
  }, [timers.length])

  useEffect(() => {
    const newlyDone = timers.filter((t) => t.done && !t.alerted)
    if (!newlyDone.length) return
    navigator.vibrate?.([300, 100, 300])
    playBeep()
    setTimers((prev) => prev.map((t) => (t.done && !t.alerted ? { ...t, alerted: true } : t)))
  }, [timers])

  const startTimer = useCallback((seconds: number, label: string) => {
    const cleanSec = Math.max(1, Math.round(seconds))
    const current = Date.now()
    setNowMs(current)
    setTimers((prev) => [
      ...prev,
      {
        id: `${current}-${Math.random()}`,
        label,
        endsAt: current + cleanSec * 1000,
        done: false,
        alerted: false,
      },
    ])
  }, [])

  const removeTimer = useCallback((timerId: string) => {
    setTimers((prev) => prev.filter((t) => t.id !== timerId))
  }, [])

  const totalSteps = recipe?.steps.length ?? 0

  const goNext = useCallback(() => {
    if (finished) return
    if (stepIdx >= totalSteps - 1) {
      setFinished(true)
    } else {
      setStepIdx((i) => i + 1)
    }
  }, [finished, stepIdx, totalSteps])

  const goPrev = useCallback(() => {
    if (finished) {
      setFinished(false)
      return
    }
    setStepIdx((i) => Math.max(0, i - 1))
  }, [finished])

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return
    swipeStart.current = { x: e.clientX, y: e.clientY }
  }

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const start = swipeStart.current
    swipeStart.current = null
    if (!start) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (dx < 0) goNext()
      else goPrev()
    }
  }

  if (!state) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col bg-bg px-4 py-6">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="mt-8 h-48 w-full" />
      </div>
    )
  }

  if (!recipe) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center bg-bg px-4">
        <EmptyState
          icon={<ChefHat className="size-7" />}
          title="Rezept nicht gefunden"
          action={
            <Button variant="primary" onClick={() => navigate('/kochen')}>
              Zurück zum Kochen
            </Button>
          }
        />
      </div>
    )
  }

  const currentStep = recipe.steps[stepIdx] ?? { text: '' }
  const foundTimers = findTimers(currentStep.text)
  const progressPct = finished
    ? 100
    : totalSteps > 0
      ? ((stepIdx + 1) / totalSteps) * 100
      : 0

  const renderStepText = (text: string) => {
    if (!foundTimers.length) return text
    const nodes: ReactNode[] = []
    let cursor = 0
    foundTimers.forEach((ft, i) => {
      if (ft.index > cursor) {
        nodes.push(text.slice(cursor, ft.index))
      }
      nodes.push(
        <button
          key={`timer-${i}-${ft.index}`}
          type="button"
          onClick={() => startTimer(ft.seconds, ft.match)}
          className="tap mx-0.5 inline-flex items-center gap-1 rounded-full bg-terra-soft px-3 py-0.5 align-baseline text-[22px] font-bold text-terra"
        >
          <Timer className="size-4 shrink-0" />
          <span>{ft.match}</span>
        </button>,
      )
      cursor = ft.index + ft.match.length
    })
    if (cursor < text.length) {
      nodes.push(text.slice(cursor))
    }
    return nodes
  }

  return (
    <div
      className="mx-auto flex min-h-dvh w-full max-w-xl flex-col bg-bg pt-safe pb-safe select-none"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
    >
      {/* Kopfzeile + Fortschrittsbalken */}
      <header className="px-4 pt-4">
        <div className="flex items-center justify-between gap-3">
          <IconButton
            label="Zurück zum Rezept"
            onClick={() => navigate(`/kochen/rezept/${recipe.id}`)}
          >
            <X className="size-5" />
          </IconButton>

          <span className="num text-[14px] font-bold text-ink-2">
            {finished
              ? 'Fertig'
              : `Schritt ${Math.min(stepIdx + 1, Math.max(1, totalSteps))} / ${Math.max(1, totalSteps)}`}
          </span>

          <Button
            variant="soft"
            size="sm"
            icon={<ListChecks className="size-4" />}
            onClick={() => setIngredientsOpen(true)}
          >
            Zutaten
          </Button>
        </div>

        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-card-2">
          <div
            className="h-full rounded-full bg-terra transition-[width] duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Schwebender Timer-Stapel oben */}
      {timers.length > 0 && (
        <div className="space-y-2 px-4 pt-3">
          {timers.map((t) => {
            const remaining = Math.max(0, Math.ceil((t.endsAt - nowMs) / 1000))
            return (
              <div
                key={t.id}
                className={cx(
                  'animate-rise flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 shadow-card',
                  t.done
                    ? 'border-terra bg-terra text-white'
                    : 'border-line bg-card text-ink',
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Timer className={cx('size-4 shrink-0', t.done ? 'text-white' : 'text-terra')} />
                  <span className="truncate text-[13px] font-semibold">{t.label}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="num text-[16px] font-bold">
                    {t.done ? 'Fertig!' : formatClock(remaining)}
                  </span>
                  <button
                    type="button"
                    aria-label="Timer abbrechen"
                    onClick={() => removeTimer(t.id)}
                    className={cx(
                      'tap grid size-7 place-items-center rounded-full',
                      t.done ? 'bg-white/20 text-white' : 'bg-card-2 text-ink-2',
                    )}
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Hauptinhalt */}
      <main className="flex flex-1 flex-col justify-center px-5 py-8">
        {finished ? (
          <div className="animate-rise flex flex-col items-center text-center">
            <div className="mb-5 grid size-20 place-items-center rounded-full bg-sage-soft text-sage">
              <Check className="size-10" strokeWidth={2.5} />
            </div>
            <h1 className="text-[32px] font-bold">Fertig!</h1>
            <p className="mt-2 max-w-xs text-[15px] text-ink-2">{recipe.title}</p>

            <div className="mt-8 w-full max-w-sm space-y-3">
              <Button
                variant="sage"
                size="lg"
                className="w-full"
                icon={<UtensilsCrossed className="size-5" />}
                onClick={() => setEatenOpen(true)}
              >
                Hab ich gegessen
              </Button>
              <Button
                variant="soft"
                size="lg"
                className="w-full"
                onClick={() => navigate(`/kochen/rezept/${recipe.id}`)}
              >
                Zurück zum Rezept
              </Button>
            </div>
          </div>
        ) : (
          <div key={stepIdx} className="animate-fade space-y-6">
            <p className="text-[26px] leading-snug font-semibold text-ink">
              {renderStepText(currentStep.text)}
            </p>

            {foundTimers.length === 0 &&
              currentStep.timerSeconds != null &&
              currentStep.timerSeconds > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      startTimer(
                        currentStep.timerSeconds!,
                        `Schritt ${stepIdx + 1}`,
                      )
                    }
                    className="tap inline-flex items-center gap-2 rounded-full bg-terra-soft px-4 py-2 text-[14px] font-bold text-terra"
                  >
                    <Timer className="size-4" />
                    <span className="num">Timer {formatClock(currentStep.timerSeconds)}</span>
                  </button>
                </div>
              )}

            <p className="text-[12px] text-ink-3">
              Wischen oder tippen zum Wechseln
            </p>
          </div>
        )}
      </main>

      {/* Untere Daumen-Navigation */}
      {!finished && (
        <footer className="border-t border-line bg-bg px-4 pt-3 pb-[max(env(safe-area-inset-bottom),16px)]">
          <div className="flex items-center gap-3">
            <Button
              variant="soft"
              size="lg"
              className="flex-1"
              disabled={stepIdx === 0}
              icon={<ChevronLeft className="size-5" />}
              onClick={goPrev}
            >
              Zurück
            </Button>
            <Button
              variant="primary"
              size="lg"
              className="flex-[1.5]"
              onClick={goNext}
            >
              <span>{stepIdx >= totalSteps - 1 ? 'Fertig' : 'Weiter'}</span>
              <ChevronRight className="size-5" />
            </Button>
          </div>
        </footer>
      )}

      {/* Zutaten-Drawer */}
      <Sheet
        open={ingredientsOpen}
        onClose={() => setIngredientsOpen(false)}
        title={`Zutaten (${portions} ${portions === 1 ? 'Portion' : 'Portionen'})`}
      >
        <div className="space-y-2 pt-2">
          {scaled.map((ing, idx) => {
            const done = Boolean(checkedIngs[idx])
            return (
              <button
                key={`${ing.name}-${idx}`}
                type="button"
                onClick={() =>
                  setCheckedIngs((prev) => ({ ...prev, [idx]: !prev[idx] }))
                }
                className={cx(
                  'tap flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-card px-3.5 py-3 text-left',
                  done && 'opacity-50',
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cx(
                      'grid size-5 shrink-0 place-items-center rounded-full border',
                      done
                        ? 'border-sage bg-sage text-white'
                        : 'border-line bg-bg',
                    )}
                  >
                    {done && <Check className="size-3" />}
                  </span>
                  <span className={cx('truncate text-[14px] font-semibold', done && 'line-through')}>
                    {ing.name}
                  </span>
                </div>
                <span className="num shrink-0 text-[13px] font-bold text-ink-2">
                  {ing.label}
                </span>
              </button>
            )
          })}
        </div>
      </Sheet>

      <EatenSheet
        open={eatenOpen}
        onClose={() => setEatenOpen(false)}
        recipe={recipe}
        initialPortions={1}
        onDone={() => navigate('/kochen')}
      />
    </div>
  )
}
