import { ChevronRight } from 'lucide-react'
import { SLOT_LABELS, SLOT_ORDER } from '../../lib/dates'
import type { MealLog, MealSlot } from '../../types'
import { Card, cx } from '../../ui/kit'
import { usePhotoUrl } from './usePhotoUrl'

interface MealSlotsProps {
  meals: MealLog[]
  activeSlot: MealSlot
  onSelectMeal: (meal: MealLog) => void
}

function MealRow({ meal, onSelect }: { meal: MealLog; onSelect: () => void }) {
  const photoUrl = usePhotoUrl(meal.photoId)

  return (
    <button
      type="button"
      onClick={onSelect}
      className="tap flex w-full items-center gap-3 rounded-2xl bg-card/85 px-3 py-2.5 text-left"
    >
      {meal.photoId != null && (
        photoUrl ? (
          <img
            src={photoUrl}
            alt={meal.title}
            className="size-11 shrink-0 rounded-xl border border-line object-cover"
          />
        ) : (
          <div className="skeleton size-11 shrink-0 rounded-xl" />
        )
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-ink">{meal.title}</p>
        <p className="num mt-0.5 text-[12px] text-ink-2">
          {Math.round(meal.macros.kcal)} kcal ·{' '}
          <span className="font-semibold text-sage">{Math.round(meal.macros.protein)} g P</span>
        </p>
      </div>
      <ChevronRight className="size-4 shrink-0 text-ink-3" />
    </button>
  )
}

export function MealSlots({ meals, activeSlot, onSelectMeal }: MealSlotsProps) {
  return (
    <div className="space-y-3">
      {SLOT_ORDER.map((slot) => {
        const slotMeals = meals.filter((m) => m.slot === slot)
        const isActive = slot === activeSlot
        const slotKcal = slotMeals.reduce((sum, m) => sum + m.macros.kcal, 0)

        return (
          <Card
            key={slot}
            className={cx('p-4', isActive && 'border-terra/30 bg-terra-soft')}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-bold text-ink">{SLOT_LABELS[slot]}</h3>
                {isActive && (
                  <span className="rounded-full bg-terra/15 px-2 py-0.5 text-[11px] font-semibold text-terra">
                    Jetzt
                  </span>
                )}
              </div>
              {slotMeals.length > 0 && (
                <span className="num text-[13px] font-semibold text-ink-2">
                  {Math.round(slotKcal)} kcal
                </span>
              )}
            </div>

            {slotMeals.length > 0 ? (
              <div className="mt-2.5 space-y-2">
                {slotMeals.map((meal) => (
                  <MealRow
                    key={meal.id ?? `${meal.loggedAt}-${meal.title}`}
                    meal={meal}
                    onSelect={() => onSelectMeal(meal)}
                  />
                ))}
              </div>
            ) : (
              <p className="mt-1.5 text-[13px] text-ink-3">Noch nichts</p>
            )}
          </Card>
        )
      })}
    </div>
  )
}
