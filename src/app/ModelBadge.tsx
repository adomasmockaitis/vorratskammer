import { useEffect, useState } from 'react'
import { getLastModel, subscribeModelState } from '../ai/aiRouter'

/** Dezenter Hinweis, welches Modell zuletzt geantwortet hat (blendet nach 6 s aus). */
export function ModelBadge() {
  const [, force] = useState(0)
  const [visible, setVisible] = useState(false)
  const last = getLastModel()
  useEffect(() => subscribeModelState(() => force((n) => n + 1)) as unknown as () => void, [])
  useEffect(() => {
    if (!last) return
    setVisible(true)
    const t = setTimeout(() => setVisible(false), 6000)
    return () => clearTimeout(t)
  }, [last?.at])
  if (!last || !visible) return null
  return (
    <div className="animate-fade pointer-events-none fixed right-3 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-30 rounded-full border border-line bg-card/90 px-2.5 py-1 text-[11px] font-medium text-ink-3 shadow-card backdrop-blur">
      ✦ {last.model}
    </div>
  )
}
