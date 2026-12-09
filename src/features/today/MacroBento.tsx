import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import type { Macros } from '../../types'
import { Bar, Card, MACRO_COLORS, Ring, cx } from '../../ui/kit'

interface MacroBentoProps {
  trackingEnabled: boolean
  macroGoals?: Macros
  totals: Macros
}

const MACRO_ROWS: { key: keyof Omit<Macros, 'kcal'>; label: string; color: string }[] = [
  { key: 'protein', label: 'Protein', color: MACRO_COLORS.protein },
  { key: 'carbs', label: 'Kohlenhydrate', color: MACRO_COLORS.carbs },
  { key: 'fat', label: 'Fett', color: MACRO_COLORS.fat },
  { key: 'fiber', label: 'Ballaststoffe', color: MACRO_COLORS.fiber },
]

export function MacroBento({ trackingEnabled, macroGoals, totals }: MacroBentoProps) {
  if (!trackingEnabled || !macroGoals) {
    return (
      <Card className="p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-bold text-ink">Makro-Tracking ist aus</p>
            <p className="mt-0.5 text-[13px] text-ink-3">
              Aktiviere Ziele im Profil, um deinen Tagesfortschritt zu sehen.
            </p>
          </div>
          <Link
            to="/profil"
            className="tap inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-card-2 px-3.5 text-[13px] font-semibold text-ink"
          >
            Zum Profil
            <ChevronRight className="size-4 text-ink-3" />
          </Link>
        </div>
      </Card>
    )
  }

  const remaining = Math.round(macroGoals.kcal - totals.kcal)
  const over = remaining < 0

  return (
    <Card className="p-4">
      <div className="flex items-center gap-5">
        <div className="flex shrink-0 flex-col items-center">
          <Ring
            value={totals.kcal}
            max={macroGoals.kcal}
            size={126}
            stroke={11}
            color={over ? 'var(--vk-berry)' : MACRO_COLORS.kcal}
          >
            <div className="flex flex-col items-center leading-none">
              <span className="text-[11px] font-medium text-ink-3">{over ? 'drüber' : 'noch'}</span>
              <span className={cx('num mt-0.5 text-[24px] leading-tight font-bold', over ? 'text-berry' : 'text-ink')}>
                {over ? Math.abs(remaining) : remaining}
              </span>
              <span className="text-[11px] text-ink-3">kcal</span>
            </div>
          </Ring>
          <span className="num mt-1.5 text-[11px] text-ink-3">
            {Math.round(totals.kcal)} / {Math.round(macroGoals.kcal)}
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-2.5">
          {MACRO_ROWS.map((row) => {
            const val = totals[row.key]
            const goal = macroGoals[row.key]
            return (
              <div key={row.key}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[12px] font-medium text-ink-2">{row.label}</span>
                  <span className="num text-[12px] text-ink-2">
                    <b className="text-ink">{Math.round(val)}</b> / {Math.round(goal)} g
                  </span>
                </div>
                <Bar value={val} max={goal} color={row.color} className="mt-1" />
              </div>
            )
          })}
        </div>
      </div>
    </Card>
  )
}
