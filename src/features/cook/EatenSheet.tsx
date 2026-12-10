import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, Check, Minus, Plus, Trash2 } from 'lucide-react'
import { db } from '../../db/db'
import { SLOT_LABELS, SLOT_ORDER, slotForTime } from '../../lib/dates'
import type { MealSlot, Recipe } from '../../types'
import { Button, Chip, Sheet, Toggle, aiErrorText, cx, toast } from '../../ui/kit'
import {
  findMatchingPantryItems,
  markEaten,
  saveLeftover,
  type DeductionChoice,
} from './recipeService'

export interface EatenSheetProps {
  open: boolean
  onClose: () => void
  recipe: Recipe
  initialPortions?: number
  onDone?: () => void
}

const DEDUCTION_OPTIONS: { value: DeductionChoice; label: string }[] = [
  { value: 'viel', label: 'Noch da' },
  { value: 'wenig', label: 'Wenig' },
  { value: 'aufgebraucht', label: 'Aufgebraucht' },
]

export function EatenSheet({ open, onClose, recipe, initialPortions, onDone }: EatenSheetProps) {
  const defaultPortions = initialPortions ?? 1
  const [portions, setPortions] = useState(defaultPortions)
  const [slot, setSlot] = useState<MealSlot>(() => slotForTime())
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [deductions, setDeductions] = useState<Record<number, DeductionChoice>>({})
  const [saveRest, setSaveRest] = useState(false)
  const [leftoverPortions, setLeftoverPortions] = useState(1)
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const pantry = useLiveQuery(() => db.pantry.toArray(), [])
  const matchedPantry = useMemo(
    () => findMatchingPantryItems(recipe.ingredients, pantry ?? []),
    [recipe.ingredients, pantry],
  )

  useEffect(() => {
    if (!open) return
    const p = initialPortions ?? 1
    setPortions(p)
    setSlot(slotForTime())
    setPhoto(null)
    setSaveRest(false)
    const remaining = Math.max(1, Math.round((recipe.basePortions || 2) - p))
    setLeftoverPortions(remaining || 1)
    setDeductions({})
  }, [open, initialPortions, recipe.id, recipe.basePortions])

  useEffect(() => {
    if (!photo) {
      setPhotoPreview(null)
      return
    }
    const url = URL.createObjectURL(photo)
    setPhotoPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  const getChoice = (id: number): DeductionChoice => deductions[id] ?? 'wenig'

  const setChoice = (id: number, choice: DeductionChoice) => {
    setDeductions((prev) => ({ ...prev, [id]: choice }))
  }

  const totalKcal = recipe.macrosPerPortion ? Math.round(recipe.macrosPerPortion.kcal * portions) : null

  const handleConfirm = async () => {
    if (recipe.id == null || saving) return
    setSaving(true)
    try {
      const list = matchedPantry
        .filter((item): item is typeof item & { id: number } => item.id != null)
        .map((item) => ({ id: item.id, level: getChoice(item.id) }))

      await markEaten(recipe.id, {
        portions,
        slot,
        photo: photo ?? undefined,
        deductions: list,
      })

      if (saveRest) {
        await saveLeftover(recipe, leftoverPortions)
        toast('Reste gespeichert – tauchen in Vorrat und Ketten auf')
      } else {
        toast('Guten Appetit – eingetragen')
      }

      onClose()
      onDone?.()
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Hab ich gegessen"
      footer={
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          loading={saving}
          icon={<Check className="size-5" />}
          onClick={handleConfirm}
        >
          Eintragen
        </Button>
      }
    >
      <div className="space-y-5 pt-2">
        {/* Portionen */}
        <div className="flex items-center justify-between rounded-2xl border border-line bg-card p-3.5">
          <div>
            <p className="text-[14px] font-semibold">Portionen gegessen</p>
            {totalKcal != null && (
              <p className="num text-[12px] text-ink-3">{totalKcal} kcal gesamt</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Portionen verringern"
              onClick={() => setPortions((p) => Math.max(0.5, Math.round((p - 0.5) * 10) / 10))}
              className="tap grid size-9 place-items-center rounded-full bg-card-2 text-ink"
            >
              <Minus className="size-4" />
            </button>
            <span className="num min-w-[3rem] text-center text-[17px] font-bold">
              {String(portions).replace('.', ',')}
            </span>
            <button
              type="button"
              aria-label="Portionen erhöhen"
              onClick={() => setPortions((p) => Math.min(12, Math.round((p + 0.5) * 10) / 10))}
              className="tap grid size-9 place-items-center rounded-full bg-card-2 text-ink"
            >
              <Plus className="size-4" />
            </button>
          </div>
        </div>

        {/* Mahlzeiten-Slot */}
        <div>
          <p className="mb-2 text-[13px] font-semibold text-ink-2">Mahlzeit</p>
          <div className="flex flex-wrap gap-2">
            {SLOT_ORDER.map((s) => (
              <Chip key={s} active={slot === s} onClick={() => setSlot(s)}>
                {SLOT_LABELS[s]}
              </Chip>
            ))}
          </div>
        </div>

        {/* Optionales Tellerfoto */}
        <div>
          <p className="mb-2 text-[13px] font-semibold text-ink-2">Tellerfoto (optional)</p>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null
              setPhoto(f)
              e.target.value = ''
            }}
          />
          {photoPreview ? (
            <div className="relative overflow-hidden rounded-2xl border border-line bg-card">
              <img src={photoPreview} alt="Tellerfoto" className="h-40 w-full object-cover" />
              <button
                type="button"
                onClick={() => setPhoto(null)}
                aria-label="Foto entfernen"
                className="tap absolute top-2 right-2 flex items-center gap-1 rounded-full bg-ink/80 px-3 py-1.5 text-[12px] font-semibold text-white"
              >
                <Trash2 className="size-3.5" />
                Entfernen
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="tap flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-card px-4 py-3.5 text-[14px] font-semibold text-ink-2"
            >
              <Camera className="size-4 text-terra" />
              Foto aufnehmen oder wählen
            </button>
          )}
        </div>

        {/* Vorrat abbuchen */}
        {matchedPantry.length > 0 && (
          <div>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <p className="text-[13px] font-semibold text-ink-2">Vorrat aktualisieren</p>
              <span className="text-[11px] text-ink-3">Gewürzregal bleibt unangetastet</span>
            </div>
            <div className="space-y-2">
              {matchedPantry.map((item) => {
                if (item.id == null) return null
                const itemId = item.id
                const choice = getChoice(itemId)
                return (
                  <div
                    key={itemId}
                    className="rounded-2xl border border-line bg-card p-3"
                  >
                    <p className="mb-2 text-[14px] font-semibold">{item.name}</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {DEDUCTION_OPTIONS.map((opt) => {
                        const active = choice === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setChoice(itemId, opt.value)}
                            className={cx(
                              'tap rounded-xl py-2 text-[12px] font-semibold',
                              active
                                ? opt.value === 'aufgebraucht'
                                  ? 'bg-berry text-white'
                                  : 'bg-sage text-white'
                                : 'bg-card-2 text-ink-2',
                            )}
                          >
                            {opt.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Reste als Zutat speichern */}
        <div className="rounded-2xl border border-line bg-card p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[14px] font-semibold">Reste als Zutat speichern</p>
              <p className="text-[12px] text-ink-3">Landet für 3 Tage in deinem Vorrat</p>
            </div>
            <Toggle checked={saveRest} onChange={setSaveRest} label="Reste speichern" />
          </div>
          {saveRest && (
            <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
              <span className="text-[13px] font-medium text-ink-2">Übrige Portionen</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Rest-Portionen verringern"
                  onClick={() => setLeftoverPortions((n) => Math.max(1, n - 1))}
                  className="tap grid size-8 place-items-center rounded-full bg-card-2 text-ink"
                >
                  <Minus className="size-3.5" />
                </button>
                <span className="num min-w-[2rem] text-center text-[15px] font-bold">{leftoverPortions}</span>
                <button
                  type="button"
                  aria-label="Rest-Portionen erhöhen"
                  onClick={() => setLeftoverPortions((n) => Math.min(10, n + 1))}
                  className="tap grid size-8 place-items-center rounded-full bg-card-2 text-ink"
                >
                  <Plus className="size-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Sheet>
  )
}
