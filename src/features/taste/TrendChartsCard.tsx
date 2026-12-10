import { useId, useMemo } from 'react'
import { TrendingUp } from 'lucide-react'
import { todayISO } from '../../lib/dates'
import type { ISODate, Macros, MealLog } from '../../types'
import { Card, EmptyState } from '../../ui/kit'
import {
  addDaysISO,
  diffDaysISO,
  formatIntDE,
  formatShortDate,
  niceCeil,
  startOfWeekISO,
} from './dateUtils'

export type HistoryRange = '7d' | '30d' | '90d' | 'all'

interface BucketPoint {
  key: ISODate
  label: string
  kcal: number
  protein: number
  hasData: boolean
}

const W = 340
const H_KCAL = 164
const H_PROT = 96
const M_L = 42
const M_R = 12
const K_T = 14
const K_B = 24
const P_T = 10
const P_B = 22

export function TrendChartsCard({
  meals,
  range,
  trackingEnabled,
  macroGoals,
}: {
  meals: MealLog[]
  range: HistoryRange
  trackingEnabled: boolean
  macroGoals?: Macros
}) {
  const gradId = useId()
  const today = todayISO()

  const { buckets, isWeekly, avgKcal, avgProtein, trackedDays } = useMemo(() => {
    const byDate = new Map<ISODate, { kcal: number; protein: number; count: number }>()
    for (const m of meals) {
      const cur = byDate.get(m.date) ?? { kcal: 0, protein: 0, count: 0 }
      cur.kcal += m.macros.kcal
      cur.protein += m.macros.protein
      cur.count += 1
      byDate.set(m.date, cur)
    }

    if (meals.length === 0) {
      return { buckets: [] as BucketPoint[], isWeekly: false, avgKcal: 0, avgProtein: 0, trackedDays: 0 }
    }

    let startDate: ISODate
    if (range === '7d') startDate = addDaysISO(today, -6)
    else if (range === '30d') startDate = addDaysISO(today, -29)
    else if (range === '90d') startDate = addDaysISO(today, -89)
    else {
      let minDate = today
      for (const d of byDate.keys()) if (d < minDate) minDate = d
      startDate = minDate
    }

    const totalDays = Math.max(1, diffDaysISO(startDate, today) + 1)
    const weekly = range === 'all' && totalDays > 45

    let sumKcal = 0
    let sumProt = 0
    let dayHits = 0
    for (const [date, agg] of byDate.entries()) {
      if (date >= startDate && date <= today) {
        sumKcal += agg.kcal
        sumProt += agg.protein
        dayHits += 1
      }
    }

    const out: BucketPoint[] = []
    if (!weekly) {
      for (let i = 0; i < totalDays; i++) {
        const d = addDaysISO(startDate, i)
        const agg = byDate.get(d)
        out.push({
          key: d,
          label: formatShortDate(d),
          kcal: agg ? agg.kcal : 0,
          protein: agg ? agg.protein : 0,
          hasData: Boolean(agg && agg.count > 0),
        })
      }
    } else {
      const firstWeek = startOfWeekISO(startDate)
      const lastWeek = startOfWeekISO(today)
      let cur = firstWeek
      while (cur <= lastWeek) {
        let wKcal = 0
        let wProt = 0
        let wDays = 0
        for (let offset = 0; offset < 7; offset++) {
          const d = addDaysISO(cur, offset)
          if (d < startDate || d > today) continue
          const agg = byDate.get(d)
          if (agg && agg.count > 0) {
            wKcal += agg.kcal
            wProt += agg.protein
            wDays += 1
          }
        }
        out.push({
          key: cur,
          label: formatShortDate(cur),
          kcal: wDays > 0 ? wKcal / wDays : 0,
          protein: wDays > 0 ? wProt / wDays : 0,
          hasData: wDays > 0,
        })
        cur = addDaysISO(cur, 7)
      }
    }

    return {
      buckets: out,
      isWeekly: weekly,
      avgKcal: dayHits > 0 ? sumKcal / dayHits : 0,
      avgProtein: dayHits > 0 ? sumProt / dayHits : 0,
      trackedDays: dayHits,
    }
  }, [meals, range, today])

  if (meals.length === 0) {
    return (
      <Card className="animate-rise p-4">
        <EmptyState
          icon={<TrendingUp className="size-7" />}
          title="Noch keine Verlaufsdaten"
          text="Sobald du Mahlzeiten einträgst, siehst du hier deinen Kalorien- und Protein-Trend."
        />
      </Card>
    )
  }

  const kcalGoal = trackingEnabled && macroGoals?.kcal ? macroGoals.kcal : undefined
  const protGoal = trackingEnabled && macroGoals?.protein ? macroGoals.protein : undefined

  const maxKcalRaw = Math.max(...buckets.map((b) => b.kcal), kcalGoal ?? 0, 500)
  const maxKcal = niceCeil(maxKcalRaw * 1.08)
  const maxProtRaw = Math.max(...buckets.map((b) => b.protein), protGoal ?? 0, 40)
  const maxProt = niceCeil(maxProtRaw * 1.1)

  const plotW = W - M_L - M_R
  const kPlotH = H_KCAL - K_T - K_B
  const pPlotH = H_PROT - P_T - P_B
  const n = buckets.length

  const xAt = (i: number) => (n <= 1 ? M_L + plotW / 2 : M_L + (i / (n - 1)) * plotW)
  const yKcal = (v: number) => K_T + kPlotH - Math.min(1, Math.max(0, v / maxKcal)) * kPlotH
  const yProt = (v: number) => P_T + pPlotH - Math.min(1, Math.max(0, v / maxProt)) * pPlotH

  const areaPoints = [
    `${xAt(0).toFixed(1)},${(K_T + kPlotH).toFixed(1)}`,
    ...buckets.map((b, i) => `${xAt(i).toFixed(1)},${yKcal(b.kcal).toFixed(1)}`),
    `${xAt(n - 1).toFixed(1)},${(K_T + kPlotH).toFixed(1)}`,
  ].join(' ')

  const tickCount = Math.min(n, 4)
  const xTickIndices: number[] = []
  if (n === 1) {
    xTickIndices.push(0)
  } else {
    for (let t = 0; t < tickCount; t++) {
      const idx = Math.round((t * (n - 1)) / (tickCount - 1))
      if (!xTickIndices.includes(idx)) xTickIndices.push(idx)
    }
  }

  const slotW = plotW / Math.max(1, n)
  const barW = Math.max(2, Math.min(18, slotW * 0.62))
  const barXAt = (i: number) => (n === 1 ? M_L + plotW / 2 - barW / 2 : M_L + (i + 0.5) * slotW - barW / 2)

  return (
    <Card className="animate-rise p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-bold">Kalorien &amp; Protein</h2>
          <p className="num mt-0.5 text-[13px] font-semibold text-terra">
            {trackedDays > 0
              ? `Ø ${formatIntDE(avgKcal)} kcal · Ø ${formatIntDE(avgProtein)} g Protein`
              : 'Keine Einträge in diesem Zeitraum'}
          </p>
        </div>
        {isWeekly && (
          <span className="rounded-full bg-card-2 px-2.5 py-1 text-[11px] font-semibold text-ink-3">
            Wochen-Ø
          </span>
        )}
      </div>

      {/* Kalorien Line/Area Chart */}
      <div className="mt-3">
        <svg viewBox={`0 0 ${W} ${H_KCAL}`} className="w-full select-none" role="img" aria-label="Kalorien-Trend">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--vk-terra)" stopOpacity={0.26} />
              <stop offset="100%" stopColor="var(--vk-terra)" stopOpacity={0.02} />
            </linearGradient>
          </defs>

          {[0, 0.5, 1].map((frac) => {
            const val = maxKcal * frac
            const y = yKcal(val)
            return (
              <g key={frac}>
                <line
                  x1={M_L}
                  y1={y}
                  x2={W - M_R}
                  y2={y}
                  stroke="var(--vk-line)"
                  strokeWidth={1}
                  strokeDasharray={frac === 0 ? undefined : '2 3'}
                />
                <text
                  x={M_L - 6}
                  y={y}
                  textAnchor="end"
                  dominantBaseline="central"
                  fill="var(--vk-ink-3)"
                  fontSize={10}
                  className="num"
                >
                  {formatIntDE(val)}
                </text>
              </g>
            )
          })}

          {kcalGoal != null && (
            <g>
              <line
                x1={M_L}
                y1={yKcal(kcalGoal)}
                x2={W - M_R}
                y2={yKcal(kcalGoal)}
                stroke="var(--vk-terra)"
                strokeWidth={1.3}
                strokeDasharray="4 4"
                strokeOpacity={0.8}
              />
              <text
                x={W - M_R - 2}
                y={yKcal(kcalGoal) - 4}
                textAnchor="end"
                fill="var(--vk-terra)"
                fontSize={9.5}
                fontWeight={600}
              >
                Ziel
              </text>
            </g>
          )}

          <polygon points={areaPoints} fill={`url(#${gradId})`} />

          {buckets.map((b, i) => {
            if (i === 0) return null
            const prev = buckets[i - 1]
            const light = !prev.hasData || !b.hasData
            return (
              <line
                key={b.key}
                x1={xAt(i - 1)}
                y1={yKcal(prev.kcal)}
                x2={xAt(i)}
                y2={yKcal(b.kcal)}
                stroke="var(--vk-terra)"
                strokeWidth={light ? 1.5 : 2.25}
                strokeOpacity={light ? 0.3 : 1}
                strokeDasharray={light ? '2 3' : undefined}
                strokeLinecap="round"
              />
            )
          })}

          {n <= 31 &&
            buckets.map((b, i) => (
              <circle
                key={b.key}
                cx={xAt(i)}
                cy={yKcal(b.kcal)}
                r={b.hasData ? (n <= 10 ? 3.5 : 2.6) : 2}
                fill={b.hasData ? 'var(--vk-terra)' : 'var(--vk-ink-3)'}
                fillOpacity={b.hasData ? 1 : 0.35}
                stroke={b.hasData ? 'var(--vk-card)' : 'none'}
                strokeWidth={1}
              />
            ))}

          {xTickIndices.map((idx, pos) => (
            <text
              key={buckets[idx].key}
              x={xAt(idx)}
              y={H_KCAL - 6}
              textAnchor={pos === 0 && xTickIndices.length > 1 ? 'start' : pos === xTickIndices.length - 1 && xTickIndices.length > 1 ? 'end' : 'middle'}
              fill="var(--vk-ink-3)"
              fontSize={10}
              className="num"
            >
              {buckets[idx].label}
            </text>
          ))}
        </svg>
      </div>

      {/* Protein Bar Chart */}
      <div className="mt-3 border-t border-line pt-3">
        <div className="mb-1 flex items-center justify-between text-[12px]">
          <span className="font-semibold text-ink-2">Protein (g)</span>
          {protGoal != null && (
            <span className="num font-medium text-sage">Ziel {Math.round(protGoal)} g</span>
          )}
        </div>
        <svg viewBox={`0 0 ${W} ${H_PROT}`} className="w-full select-none" role="img" aria-label="Protein-Trend">
          {[0, 0.5, 1].map((frac) => {
            const val = maxProt * frac
            const y = yProt(val)
            return (
              <g key={frac}>
                <line
                  x1={M_L}
                  y1={y}
                  x2={W - M_R}
                  y2={y}
                  stroke="var(--vk-line)"
                  strokeWidth={1}
                  strokeDasharray={frac === 0 ? undefined : '2 3'}
                />
                <text
                  x={M_L - 6}
                  y={y}
                  textAnchor="end"
                  dominantBaseline="central"
                  fill="var(--vk-ink-3)"
                  fontSize={10}
                  className="num"
                >
                  {Math.round(val)}
                </text>
              </g>
            )
          })}

          {protGoal != null && (
            <line
              x1={M_L}
              y1={yProt(protGoal)}
              x2={W - M_R}
              y2={yProt(protGoal)}
              stroke="var(--vk-sage)"
              strokeWidth={1.25}
              strokeDasharray="4 4"
              strokeOpacity={0.85}
            />
          )}

          {buckets.map((b, i) => {
            const top = yProt(b.protein)
            const base = P_T + pPlotH
            const h = b.hasData ? Math.max(2, base - top) : 2
            const hitGoal = protGoal != null && b.protein >= protGoal * 0.9
            return (
              <rect
                key={b.key}
                x={barXAt(i)}
                y={b.hasData ? top : base - 2}
                width={barW}
                height={h}
                rx={Math.min(3, barW / 2)}
                fill={b.hasData ? 'var(--vk-sage)' : 'var(--vk-ink-3)'}
                fillOpacity={b.hasData ? (hitGoal ? 0.95 : 0.65) : 0.22}
              />
            )
          })}

          {xTickIndices.map((idx, pos) => (
            <text
              key={buckets[idx].key}
              x={barXAt(idx) + barW / 2}
              y={H_PROT - 5}
              textAnchor={pos === 0 && xTickIndices.length > 1 ? 'start' : pos === xTickIndices.length - 1 && xTickIndices.length > 1 ? 'end' : 'middle'}
              fill="var(--vk-ink-3)"
              fontSize={10}
              className="num"
            >
              {buckets[idx].label}
            </text>
          ))}
        </svg>
      </div>
    </Card>
  )
}
