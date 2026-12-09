/**
 * Wetter-Kontext über Open-Meteo (kostenlos, ohne Key, CORS ok).
 * Standort: nur nach Zustimmung (Geolocation), auf 2 Nachkommastellen gerundet (~1 km),
 * Ergebnis 1 h im localStorage gecacht.
 */
export interface WeatherNow {
  tempC: number
  code: number
  label: string
  isDay: boolean
  fetchedAt: number
}

const CACHE = 'vk.weather'
const POS = 'vk.weatherPos'
const TTL = 60 * 60 * 1000

const CODES: [number[], string][] = [
  [[0], 'klar'],
  [[1, 2], 'leicht bewölkt'],
  [[3], 'bewölkt'],
  [[45, 48], 'neblig'],
  [[51, 53, 55, 56, 57], 'Nieselregen'],
  [[61, 63, 65, 66, 67, 80, 81, 82], 'Regen'],
  [[71, 73, 75, 77, 85, 86], 'Schnee'],
  [[95, 96, 99], 'Gewitter'],
]
export const weatherLabel = (code: number) => CODES.find(([c]) => c.includes(code))?.[1] ?? 'wechselhaft'

export function cachedWeather(): WeatherNow | null {
  try {
    const w = JSON.parse(localStorage.getItem(CACHE) || 'null') as WeatherNow | null
    return w && Date.now() - w.fetchedAt < TTL ? w : null
  } catch {
    return null
  }
}

export const weatherEnabled = () => !!localStorage.getItem(POS)
export const disableWeather = () => {
  localStorage.removeItem(POS)
  localStorage.removeItem(CACHE)
}

function getPosition(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 }),
      reject,
      { maximumAge: 6 * TTL, timeout: 10_000 },
    ),
  )
}

/** Holt das Wetter. `ask=true` darf nach dem Standort fragen (nur nach Nutzer-Klick aufrufen). */
export async function getWeather(ask = false): Promise<WeatherNow | null> {
  const cached = cachedWeather()
  if (cached) return cached
  let pos: { lat: number; lon: number } | null = null
  try {
    pos = JSON.parse(localStorage.getItem(POS) || 'null')
  } catch {
    pos = null
  }
  if (!pos) {
    if (!ask || !('geolocation' in navigator)) return null
    pos = await getPosition()
    localStorage.setItem(POS, JSON.stringify(pos))
  }
  const res = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${pos.lat}&longitude=${pos.lon}&current=temperature_2m,weather_code,is_day&timezone=auto`,
  )
  if (!res.ok) return null
  const j = await res.json()
  const w: WeatherNow = {
    tempC: Math.round(j.current.temperature_2m),
    code: j.current.weather_code,
    label: weatherLabel(j.current.weather_code),
    isDay: j.current.is_day === 1,
    fetchedAt: Date.now(),
  }
  localStorage.setItem(CACHE, JSON.stringify(w))
  return w
}

/** Kurzer Kontext-Text für den Rezept-Prompt. */
export const weatherContext = (w: WeatherNow) => `${w.tempC} °C, ${w.label}${w.isDay ? '' : ', abends'}`
