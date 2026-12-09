import { useState } from 'react'
import { Clock, Trash2 } from 'lucide-react'
import { db } from '../../db/db'
import { SLOT_LABELS, SLOT_ORDER } from '../../lib/dates'
import type { MealLog, MealSlot } from '../../types'
import { Button, Segmented, Sheet, toast } from '../../ui/kit'
import { usePhotoUrl } from './usePhotoUrl'

interface MealDetailSheetProps {
  meal: MealLog | null
  onClose: () => void
}

const SOURCE_LABELS: Record<MealLog['source'], string> = {
  rezept: 'Rezept',
  text: 'Text',
  foto: 'Foto',
  sprache: 'Sprache',
  manuell: 'Manuell',
}

function formatTime(ts: number) {
  return new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(new Date(ts))
}

export function MealDetailSheet({ meal, onClose }: MealDetailSheetProps) {
  const [busy, setBusy] = useState(false)
  const photoUrl = usePhotoUrl(meal?.photoId)

  async function handleMove(nextSlot: MealSlot) {
    if (!meal?.id || nextSlot === meal.slot) return
    try {
      await db.meals.update(meal.id, { slot: nextSlot })
      toast(`Zu ${SLOT_LABELS[nextSlot]} verschoben`)
    } catch {
      toast('Konnte nicht verschoben werden.', 'error')
    }
  }

  async function handleDelete() {
    if (!meal?.id) return
    setBusy(true)
    try {
      const photoId = meal.photoId
      await db.meals.delete(meal.id)
      if (photoId != null) {
        const remaining = await db.meals.filter((m) => m.photoId === photoId).count()
        if (remaining === 0) await db.photos.delete(photoId)
      }
      toast('Eintrag gelöscht', 'info')
      onClose()
    } catch {
      toast('Konnte nicht gelöscht werden.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={meal !== null}
      onClose={onClose}
      title={meal?.title ?? 'Mahlzeit'}
      footer={
        meal && (
          <Button
            variant="danger"
            icon={<Trash2 className="size-4" />}
            loading={busy}
            onClick={handleDelete}
            className="w-full"
          >
            Löschen
          </Button>
        )
      }
    >
      {meal && (
        <div className="space-y-4 pt-1">
          {photoUrl && (
            <img
              src={photoUrl}
              alt={meal.title}
              className="max-h-56 w-full rounded-2xl border border-line object-cover"
            />
          )}

          <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-3">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" />
              <span className="num">{formatTime(meal.loggedAt)} Uhr</span>
            </span>
            <span>·</span>
            <span>{SOURCE_LABELS[meal.source]}</span>
            {meal.portions !== 1 && (
              <>
                <span>·</span>
                <span className="num">{String(meal.portions).replace('.', ',')} Portionen</span>
              </>
            )}
          </div>

          <div className="rounded-card border border-line bg-card p-4">
            <p className="num text-[22px] font-bold text-ink">{Math.round(meal.macros.kcal)} kcal</p>
            <div className="mt-3 grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-card-2 px-2 py-2">
                <p className="text-[11px] text-ink-3">Protein</p>
                <p className="num text-[14px] font-bold text-sage">{Math.round(meal.macros.protein)} g</p>
              </div>
              <div className="rounded-xl bg-card-2 px-2 py-2">
                <p className="text-[11px] text-ink-3">Kohlenh.</p>
                <p className="num text-[14px] font-bold text-amber">{Math.round(meal.macros.carbs)} g</p>
              </div>
              <div className="rounded-xl bg-card-2 px-2 py-2">
                <p className="text-[11px] text-ink-3">Fett</p>
                <p className="num text-[14px] font-bold text-berry">{Math.round(meal.macros.fat)} g</p>
              </div>
              <div className="rounded-xl bg-card-2 px-2 py-2">
                <p className="text-[11px] text-ink-3">Ballastst.</p>
                <p className="num text-[14px] font-bold text-ink-2">{Math.round(meal.macros.fiber)} g</p>
              </div>
            </div>
          </div>

          {meal.note && (
            <p className="rounded-2xl bg-card-2 px-3.5 py-2.5 text-[13px] text-ink-2">{meal.note}</p>
          )}

          <div>
            <p className="mb-1.5 text-[13px] font-semibold text-ink-2">Verschieben</p>
            <Segmented
              value={meal.slot}
              onChange={handleMove}
              options={SLOT_ORDER.map((s) => ({
                value: s,
                label: <span className="truncate px-1 text-[12px] sm:text-[13px]">{SLOT_LABELS[s]}</span>,
              }))}
            />
          </div>
        </div>
      )}
    </Sheet>
  )
}
