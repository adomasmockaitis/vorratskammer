/** Findet Zeitangaben im Schritt-Text ("10 Minuten", "2–3 Min.", "30 Sek", "1 Std") → Sekunden. */
export interface FoundTimer {
  match: string
  index: number
  seconds: number
}

const RE = /(\d+(?:[.,]\d+)?)(?:\s*(?:–|-|bis)\s*(\d+(?:[.,]\d+)?))?\s*(Stunden?|Std\.?|Minuten?|Min\.?|Sekunden?|Sek\.?)/gi

export function findTimers(text: string): FoundTimer[] {
  const out: FoundTimer[] = []
  for (const m of text.matchAll(RE)) {
    const a = parseFloat(m[1].replace(',', '.'))
    const b = m[2] ? parseFloat(m[2].replace(',', '.')) : a
    const val = Math.max(a, b)
    const u = m[3].toLowerCase()
    const mult = u.startsWith('st') ? 3600 : u.startsWith('min') ? 60 : 1
    out.push({ match: m[0], index: m.index ?? 0, seconds: Math.round(val * mult) })
  }
  return out
}

export function formatClock(sec: number) {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`
}
