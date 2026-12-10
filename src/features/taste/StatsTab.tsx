import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import {
  ChefHat,
  Euro,
  Flame,
  Heart,
  Leaf,
  Sparkles,
  Trophy,
  UtensilsCrossed,
} from 'lucide-react'
import { useProfile } from '../../app/useProfile'
import { db } from '../../db/db'
import { todayISO } from '../../lib/dates'
import type { ISODate, Recipe, RecipeCategory } from '../../types'
import { Button, Card, EmptyState, Skeleton } from '../../ui/kit'
import { CATEGORY_STYLE } from '../../ui/RecipeCard'
import { addDaysISO, diffDaysISO, formatEuroDE } from './dateUtils'

export function StatsTab() {
  const navigate = useNavigate()
  const profile = useProfile()

  const rawData = useLiveQuery(async () => {
    const [interactions, meals, recipes] = await Promise.all([
      db.interactions.toArray(),
      db.meals.toArray(),
      db.recipes.toArray(),
    ])
    return { interactions, meals, recipes }
  }, [])

  const today = todayISO()

  const stats = useMemo(() => {
    if (!rawData) return null

    const now = new Date()
    const currentYear = now.getFullYear()
    const currentMonth = now.getMonth()

    const interactions = rawData.interactions.filter((i) => !i.guest)
    const meals = rawData.meals.filter((m) => !m.guest)
    const recipes = rawData.recipes.filter((r) => !r.guest)

    const recipeById = new Map<number, Recipe>()
    for (const r of recipes) {
      if (r.id != null) recipeById.set(r.id, r)
    }

    const cookedInteractions = interactions.filter((i) => i.type === 'gekocht')
    const cookedTotal = cookedInteractions.length

    let cookedThisYear = 0
    let cookedThisMonth = 0
    for (const i of cookedInteractions) {
      const d = new Date(i.at)
      if (d.getFullYear() === currentYear) {
        cookedThisYear++
        if (d.getMonth() === currentMonth) cookedThisMonth++
      }
    }

    // Ø Preis pro Portion aus gekochten Rezepten
    let priceSum = 0
    let priceCount = 0
    for (const i of cookedInteractions) {
      if (i.recipeId == null) continue
      const r = recipeById.get(i.recipeId)
      if (r?.pricePerPortion != null) {
        priceSum += r.pricePerPortion
        priceCount++
      }
    }
    if (priceCount === 0) {
      for (const r of recipes) {
        if (r.status === 'gekocht' && r.pricePerPortion != null) {
          priceSum += r.pricePerPortion
          priceCount++
        }
      }
    }
    const avgPrice = priceCount > 0 ? priceSum / priceCount : null

    // Gerettete Lebensmittel
    const rescuedTotal = interactions.reduce((sum, i) => sum + (i.rescued ?? 0), 0)

    // Protein-Streak: aufeinanderfolgende Tage bis heute mit >= 90 % Tagesziel
    const showProteinStreak = Boolean(profile?.trackingEnabled && profile?.macroGoals?.protein)
    let proteinStreak = 0
    if (showProteinStreak && profile?.macroGoals?.protein) {
      const target = profile.macroGoals.protein * 0.9
      const proteinByDate = new Map<ISODate, number>()
      for (const m of meals) {
        proteinByDate.set(m.date, (proteinByDate.get(m.date) ?? 0) + m.macros.protein)
      }
      let cursor = today
      while ((proteinByDate.get(cursor) ?? 0) >= target) {
        proteinStreak++
        cursor = addDaysISO(cursor, -1)
      }
    }

    // Top-Küchenstile (Top 3 Kategorien gekochter Rezepte)
    const catCounts = new Map<RecipeCategory, number>()
    for (const i of cookedInteractions) {
      if (i.recipeId == null) continue
      const r = recipeById.get(i.recipeId)
      if (r) catCounts.set(r.category, (catCounts.get(r.category) ?? 0) + 1)
    }
    if (catCounts.size === 0) {
      for (const r of recipes) {
        if (r.status === 'gekocht') {
          catCounts.set(r.category, (catCounts.get(r.category) ?? 0) + 1)
        }
      }
    }
    const topCuisines = [...catCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)

    // Lieblingsgericht
    const dishCounts = new Map<string, { title: string; count: number; latestAt: number; recipeId?: number }>()
    for (const i of cookedInteractions) {
      const key = i.recipeId != null ? `id:${i.recipeId}` : `t:${i.recipeTitle.toLowerCase()}`
      const cur = dishCounts.get(key)
      if (cur) {
        cur.count += 1
        if (i.at > cur.latestAt) {
          cur.latestAt = i.at
          cur.title = i.recipeTitle
        }
      } else {
        dishCounts.set(key, {
          title: i.recipeTitle,
          count: 1,
          latestAt: i.at,
          recipeId: i.recipeId,
        })
      }
    }
    const favoriteDish =
      [...dishCounts.values()].sort((a, b) => (b.count !== a.count ? b.count - a.count : b.latestAt - a.latestAt))[0] ??
      null

    // Längste Koch-Serie (aufeinanderfolgende Tage mit mindestens einer 'rezept'-Mahlzeit)
    const cookedDates = [...new Set(meals.filter((m) => m.source === 'rezept').map((m) => m.date))].sort()
    let longestCookStreak = 0
    let run = 0
    let prevDate: ISODate | null = null
    for (const d of cookedDates) {
      if (prevDate && diffDaysISO(prevDate, d) === 1) run += 1
      else run = 1
      if (run > longestCookStreak) longestCookStreak = run
      prevDate = d
    }

    return {
      currentYear,
      cookedTotal,
      cookedThisYear,
      cookedThisMonth,
      avgPrice,
      rescuedTotal,
      showProteinStreak,
      proteinStreak,
      topCuisines,
      favoriteDish,
      longestCookStreak,
    }
  }, [rawData, profile, today])

  if (!stats) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 w-full rounded-card" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-28 rounded-card" />
          <Skeleton className="h-28 rounded-card" />
          <Skeleton className="h-28 rounded-card" />
          <Skeleton className="h-28 rounded-card" />
        </div>
      </div>
    )
  }

  if (stats.cookedTotal === 0) {
    return (
      <Card className="animate-rise p-4">
        <EmptyState
          icon={<ChefHat className="size-7" />}
          title={`Dein Küchenjahr ${stats.currentYear}`}
          text="Sobald du dein erstes Rezept gekocht und eingetragen hast, füllt sich hier dein Rückblick."
          action={
            <Button onClick={() => navigate('/kochen')}>
              Jetzt kochen
            </Button>
          }
        />
      </Card>
    )
  }

  const maxCatCount = stats.topCuisines[0]?.[1] ?? 1

  return (
    <div className="space-y-4">
      {/* Hero Card */}
      <div className="animate-rise rounded-card bg-gradient-to-br from-terra to-amber p-5 text-white shadow-card">
        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-white/85">
          <Sparkles className="size-3.5" />
          <span>Rückblick</span>
        </div>
        <h2 className="mt-1 text-[23px] leading-tight font-bold">
          Dein Küchenjahr {stats.currentYear}
        </h2>

        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-white/15 p-3 backdrop-blur-xs">
          <div>
            <p className="num text-[22px] leading-none font-bold">{stats.cookedThisYear}</p>
            <p className="mt-1 text-[11px] font-medium text-white/85">Gekocht</p>
          </div>
          <div>
            <p className="num text-[22px] leading-none font-bold">{stats.rescuedTotal}</p>
            <p className="mt-1 text-[11px] font-medium text-white/85">Gerettet</p>
          </div>
          <div>
            <p className="num text-[22px] leading-none font-bold">
              {stats.longestCookStreak} {stats.longestCookStreak === 1 ? 'Tag' : 'Tage'}
            </p>
            <p className="mt-1 text-[11px] font-medium text-white/85">Beste Serie</p>
          </div>
        </div>
      </div>

      {/* Bento Grid */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="animate-rise p-4 [animation-delay:50ms]">
          <div className="flex items-center justify-between text-ink-3">
            <span className="text-[12px] font-semibold text-ink-2">Gekochte Gerichte</span>
            <UtensilsCrossed className="size-4 text-terra" />
          </div>
          <p className="num mt-2 text-[28px] leading-none font-bold text-ink">{stats.cookedTotal}</p>
          <p className="num mt-1.5 text-[12px] text-ink-3">
            {stats.cookedThisMonth} diesen Monat
          </p>
        </Card>

        <Card className="animate-rise p-4 [animation-delay:100ms]">
          <div className="flex items-center justify-between text-ink-3">
            <span className="text-[12px] font-semibold text-ink-2">Ø Preis / Portion</span>
            <Euro className="size-4 text-amber" />
          </div>
          <p className="num mt-2 text-[28px] leading-none font-bold text-ink">
            {stats.avgPrice != null ? formatEuroDE(stats.avgPrice) : '–'}
          </p>
          <p className="mt-1.5 text-[12px] text-ink-3">
            {stats.avgPrice != null ? 'Aus deinen Bons' : 'Noch keine Bon-Preise'}
          </p>
        </Card>

        <Card className="animate-rise p-4 [animation-delay:150ms]">
          <div className="flex items-center justify-between text-ink-3">
            <span className="text-[12px] font-semibold text-ink-2">Gerettet</span>
            <Leaf className="size-4 text-sage" />
          </div>
          <p className="num mt-2 text-[28px] leading-none font-bold text-sage">{stats.rescuedTotal}</p>
          <p className="mt-1.5 text-[12px] text-ink-3">
            {stats.rescuedTotal === 1 ? 'Zutat vor Ablauf' : 'Zutaten vor Ablauf'}
          </p>
        </Card>

        <Card className="animate-rise p-4 [animation-delay:200ms]">
          <div className="flex items-center justify-between text-ink-3">
            <span className="text-[12px] font-semibold text-ink-2">Längste Koch-Serie</span>
            <Trophy className="size-4 text-terra" />
          </div>
          <p className="num mt-2 text-[28px] leading-none font-bold text-ink">
            {stats.longestCookStreak}{' '}
            <span className="text-[15px] font-semibold text-ink-2">
              {stats.longestCookStreak === 1 ? 'Tag' : 'Tage'}
            </span>
          </p>
          <p className="mt-1.5 text-[12px] text-ink-3">Selbst gekocht in Folge</p>
        </Card>

        {stats.showProteinStreak && (
          <Card className="animate-rise col-span-2 p-4 [animation-delay:250ms]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <Flame className="size-4 text-sage" />
                  <span className="text-[13px] font-semibold text-ink-2">Protein-Streak</span>
                </div>
                <p className="mt-1 text-[12px] text-ink-3">
                  Tage in Folge bis heute mit mindestens 90 % deines Proteinziels
                </p>
              </div>
              <p className="num shrink-0 text-[28px] leading-none font-bold text-sage">
                {stats.proteinStreak}{' '}
                <span className="text-[14px] font-semibold text-ink-2">
                  {stats.proteinStreak === 1 ? 'Tag' : 'Tage'}
                </span>
              </p>
            </div>
          </Card>
        )}

        {stats.favoriteDish && (
          <Card
            className="animate-rise col-span-2 p-4"
            onClick={
              stats.favoriteDish.recipeId != null
                ? () => navigate(`/kochen/rezept/${stats.favoriteDish!.recipeId}`)
                : undefined
            }
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-2">
                  <Heart className="size-4 text-terra" />
                  <span>Lieblingsgericht</span>
                </div>
                <p className="mt-1.5 truncate text-[17px] font-bold text-ink">
                  {stats.favoriteDish.title}
                </p>
              </div>
              <span className="num shrink-0 rounded-full bg-terra-soft px-3 py-1 text-[13px] font-bold text-terra">
                {stats.favoriteDish.count}× gekocht
              </span>
            </div>
          </Card>
        )}

        {stats.topCuisines.length > 0 && (
          <Card className="animate-rise col-span-2 p-5 [animation-delay:300ms]">
            <h3 className="text-[16px] font-bold text-ink">Top-Küchenstile</h3>
            <p className="mt-0.5 text-[12px] text-ink-3">Deine meistgekochten Kategorien</p>
            <div className="mt-4 space-y-3">
              {stats.topCuisines.map(([cat, count]) => {
                const st = CATEGORY_STYLE[cat] ?? CATEGORY_STYLE.sonstiges
                const Icon = st.icon
                const pct = Math.max(12, Math.round((count / maxCatCount) * 100))
                return (
                  <div key={cat}>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="grid size-7 place-items-center rounded-xl"
                          style={{
                            background: `linear-gradient(135deg, ${st.from}, ${st.to})`,
                            color: st.ink,
                          }}
                        >
                          <Icon className="size-3.5" />
                        </span>
                        <span className="text-[14px] font-semibold text-ink">{st.label}</span>
                      </div>
                      <span className="num text-[13px] font-bold text-ink-2">{count}×</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-card-2">
                      <div
                        className="h-full rounded-full transition-[width] duration-700"
                        style={{
                          width: `${pct}%`,
                          background: `linear-gradient(90deg, ${st.from}, ${st.to})`,
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        )}
      </div>
    </div>
  )
}
