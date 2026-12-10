import { Camera } from 'lucide-react'
import type { ISODate, MealLog } from '../../types'
import { Card } from '../../ui/kit'
import { formatShortDate } from './dateUtils'
import { PhotoThumb } from './photoHelpers'

export function PhotoStripCard({
  meals,
  onSelectDay,
}: {
  meals: MealLog[]
  onSelectDay: (iso: ISODate) => void
}) {
  const photos = meals.filter((m) => m.photoId != null).slice(0, 30)

  return (
    <Card className="animate-rise p-5 [animation-delay:120ms]">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[17px] font-bold">Food-Tagebuch</h2>
        {photos.length > 0 && (
          <span className="num text-[12px] text-ink-3">{photos.length} Fotos</span>
        )}
      </div>

      {photos.length === 0 ? (
        <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-dashed border-line bg-bg px-4 py-3 text-[13px] text-ink-3">
          <Camera className="size-4 shrink-0" />
          <span>Noch keine Tellerfotos – beim Eintragen einfach ein Foto anhängen.</span>
        </div>
      ) : (
        <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-1">
          {photos.map((m) => (
            <button
              key={m.id ?? `${m.loggedAt}-${m.photoId}`}
              type="button"
              onClick={() => onSelectDay(m.date)}
              className="tap w-28 shrink-0 text-left"
            >
              <PhotoThumb
                photoId={m.photoId}
                alt={m.title}
                className="h-24 w-28 rounded-2xl border border-line bg-card-2"
              />
              <p className="mt-1.5 line-clamp-1 text-[12px] font-semibold text-ink">{m.title}</p>
              <p className="num text-[11px] text-ink-3">{formatShortDate(m.date)}</p>
            </button>
          ))}
        </div>
      )}
    </Card>
  )
}
