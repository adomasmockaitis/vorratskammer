import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { BubblesCard } from './BubblesCard'
import { GalaxyCard } from './GalaxyCard'
import { RadarCard } from './RadarCard'

export function TasteTab() {
  const [modelSignals, setModelSignals] = useState<number | null>(null)
  const pendingCount = useLiveQuery(() => db.embeddingQueue.count(), []) ?? 0

  return (
    <div className="space-y-4">
      <RadarCard />
      <GalaxyCard onModelLoaded={setModelSignals} />
      <BubblesCard />

      <p className="px-1 text-center text-[12px] text-ink-3">
        {modelSignals != null && (
          <>
            Dein Geschmacksmodell nutzt <span className="num font-semibold text-ink-2">{modelSignals}</span>{' '}
            {modelSignals === 1 ? 'Signal' : 'Signale'}
            {' · '}
          </>
        )}
        {pendingCount > 0 ? (
          <>
            <span className="num font-semibold text-ink-2">{pendingCount}</span>{' '}
            {pendingCount === 1 ? 'Gericht wartet' : 'Gerichte warten'} noch aufs Einlernen
          </>
        ) : (
          'Alle Gerichte eingelernt'
        )}
      </p>
    </div>
  )
}
