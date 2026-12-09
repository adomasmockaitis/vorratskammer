import type { ActivityLevel, BodyData, Macros } from '../types'

const ACTIVITY: Record<ActivityLevel, number> = {
  sitzend: 1.2,
  leicht: 1.375,
  moderat: 1.55,
  aktiv: 1.725,
  sehr_aktiv: 1.9,
}

/** Grundumsatz nach Mifflin-St Jeor. */
export function bmr(b: BodyData) {
  return 10 * b.weightKg + 6.25 * b.heightCm - 5 * b.age + (b.sex === 'm' ? 5 : -161)
}

/** Tagesziele: TDEE ± Ziel, Protein nach Körpergewicht, Fett 28 %, Rest Kohlenhydrate. */
export function computeMacroGoals(b: BodyData): Macros {
  const tdee = bmr(b) * ACTIVITY[b.activity]
  const kcal = Math.round(b.goal === 'abnehmen' ? tdee - 450 : b.goal === 'aufbauen' ? tdee + 300 : tdee)
  const protein = Math.round(b.weightKg * (b.goal === 'halten' ? 1.6 : 2.0))
  const fat = Math.round((kcal * 0.28) / 9)
  const carbs = Math.max(50, Math.round((kcal - protein * 4 - fat * 9) / 4))
  const fiber = Math.round((kcal / 1000) * 14)
  return { kcal, protein, carbs, fat, fiber }
}

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sitzend: 'Kaum Bewegung',
  leicht: 'Leicht aktiv',
  moderat: 'Moderat (3–5× Sport)',
  aktiv: 'Sehr aktiv',
  sehr_aktiv: 'Extrem aktiv',
}
