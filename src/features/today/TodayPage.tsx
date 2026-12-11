import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Camera, CloudSun, HardDriveDownload, Mic, Sparkles, Type } from 'lucide-react'
import { updateProfile, useProfile } from '../../app/useProfile'
import { db } from '../../db/db'
import { backupDue, downloadBackup } from '../../lib/backup'
import { greeting, slotForTime, todayISO } from '../../lib/dates'
import { addMacros } from '../../lib/nutrition'
import { cachedWeather, getWeather, weatherEnabled, type WeatherNow } from '../../lib/weather'
import { EMPTY_MACROS } from '../../types'
import { Button, Card, Page, PageHeader, SectionTitle, Skeleton, toast } from '../../ui/kit'
import { CheapCookCard } from './CheapCookCard'
import { ExpiryRadar } from './ExpiryRadar'
import { MacroBento } from './MacroBento'
import { MealDetailSheet } from './MealDetailSheet'
import { MealSlots } from './MealSlots'
import { QuickLogSheet, type QuickLogMode } from './QuickLogSheet'

const WET_WEATHER_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99])
const NOUN_WEATHER_LABELS = new Set(['Regen', 'Nieselregen', 'Schnee', 'Gewitter'])

function weatherIdeaText(w: WeatherNow): string {
  const cond = NOUN_WEATHER_LABELS.has(w.label) ? `${w.tempC} °C und ${w.label}` : `${w.tempC} °C, ${w.label}`
  const isWet = WET_WEATHER_CODES.has(w.code)
  if (w.tempC <= 10 && isWet) return `${cond} – perfekt für was Warmes aus dem Topf`
  if (w.tempC <= 10 || isWet) return `${cond} – perfekt für Suppe, Eintopf oder Curry`
  if (w.tempC >= 24) return `${cond} – perfekt für einen frischen Salat oder eine Bowl`
  return `${cond} – was passt heute auf den Teller?`
}

export default function TodayPage() {
  const navigate = useNavigate()
  const profile = useProfile()
  const today = todayISO()
  const activeSlot = slotForTime()

  const dateLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('de-DE', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }).format(new Date()),
    [today],
  )

  const meals = useLiveQuery(
    () => db.meals.where('date').equals(today).sortBy('loggedAt'),
    [today],
  )

  const totals = useMemo(
    () => (meals ?? []).reduce((acc, m) => addMacros(acc, m.macros), EMPTY_MACROS),
    [meals],
  )

  const [quickLogMode, setQuickLogMode] = useState<QuickLogMode | null>(null)
  const [selectedMealId, setSelectedMealId] = useState<number | null>(null)
  const [backingUp, setBackingUp] = useState(false)
  const [weatherOn, setWeatherOn] = useState(() => weatherEnabled())
  const [weather, setWeather] = useState<WeatherNow | null>(() => (weatherEnabled() ? cachedWeather() : null))
  const [enablingWeather, setEnablingWeather] = useState(false)

  useEffect(() => {
    if (!weatherOn || weather) return
    let cancelled = false
    getWeather(false)
      .then((w) => {
        if (!cancelled && w) setWeather(w)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [weatherOn, weather])

  const selectedMeal = useMemo(
    () => meals?.find((m) => m.id === selectedMealId) ?? null,
    [meals, selectedMealId],
  )

  async function handleBackupNow() {
    setBackingUp(true)
    try {
      await downloadBackup()
      await updateProfile({ lastBackupAt: Date.now() })
      toast('Backup gespeichert')
    } catch {
      toast('Backup konnte nicht erstellt werden.', 'error')
    } finally {
      setBackingUp(false)
    }
  }

  async function handleBackupLater() {
    await updateProfile({ backupReminderDismissedAt: Date.now() })
  }

  async function handleEnableWeather() {
    if (enablingWeather) return
    setEnablingWeather(true)
    try {
      const w = await getWeather(true)
      if (w) {
        setWeatherOn(true)
        setWeather(w)
        toast(`Wetter aktiv: ${w.tempC} °C, ${w.label}`)
      } else {
        toast('Wetter konnte nicht geladen werden.', 'error')
      }
    } catch {
      toast('Standortberechtigung wurde abgelehnt oder ist nicht verfügbar.', 'error')
    } finally {
      setEnablingWeather(false)
    }
  }

  return (
    <Page>
      <PageHeader eyebrow={dateLabel} title={greeting()} />

      <div className="space-y-4">
        {profile && backupDue(profile) && (
          <Card className="p-4">
            <div className="flex items-start gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-card-2 text-ink-2">
                <HardDriveDownload className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold text-ink">
                  Zeit für ein Backup? Deine Daten liegen nur auf diesem Gerät.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="primary" loading={backingUp} onClick={handleBackupNow}>
                    Jetzt sichern
                  </Button>
                  <Button size="sm" variant="ghost" onClick={handleBackupLater}>
                    Später
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        )}

        {profile ? (
          <MacroBento
            trackingEnabled={profile.trackingEnabled}
            macroGoals={profile.macroGoals}
            totals={totals}
          />
        ) : (
          <Skeleton className="h-36 w-full rounded-card" />
        )}

        <div className="grid grid-cols-3 gap-2.5">
          {(
            [
              { mode: 'text', label: 'Text', Icon: Type },
              { mode: 'foto', label: 'Foto', Icon: Camera },
              { mode: 'sprache', label: 'Sprache', Icon: Mic },
            ] as const
          ).map(({ mode, label, Icon }) => (
            <button
              key={mode}
              type="button"
              onClick={() => setQuickLogMode(mode)}
              className="tap flex flex-col items-center justify-center gap-1.5 rounded-card border border-line bg-card py-3.5 shadow-card"
            >
              <div className="grid size-9 place-items-center rounded-xl bg-terra-soft text-terra">
                <Icon className="size-4.5" />
              </div>
              <span className="text-[13px] font-semibold text-ink">{label}</span>
            </button>
          ))}
        </div>

        <ExpiryRadar />

        <CheapCookCard />
      </div>

      <SectionTitle>Heute gegessen</SectionTitle>
      <MealSlots
        meals={meals ?? []}
        activeSlot={activeSlot}
        onSelectMeal={(m) => setSelectedMealId(m.id ?? null)}
      />

      <div
        role="button"
        tabIndex={0}
        onClick={() => navigate('/kochen')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            navigate('/kochen')
          }
        }}
        className="tap mt-6 flex cursor-pointer items-center justify-between gap-4 rounded-card bg-gradient-to-br from-terra to-amber p-5 text-white shadow-card"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-white/85">
            {weatherOn && weather ? <CloudSun className="size-3.5" /> : <Sparkles className="size-3.5" />}
            <span>Tagesidee</span>
          </div>
          <p className="mt-1 text-[16px] leading-snug font-bold">
            {weatherOn && weather ? weatherIdeaText(weather) : 'Keine Idee? Lass dir was vorschlagen'}
          </p>
        </div>
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-white/20">
          <ArrowRight className="size-5" />
        </div>
      </div>

      {!weatherOn && (
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            disabled={enablingWeather}
            onClick={() => void handleEnableWeather()}
            className="tap inline-flex items-center gap-1.5 px-2 py-1 text-[12px] font-semibold text-ink-3 hover:text-ink-2 disabled:opacity-50"
          >
            <CloudSun className="size-3.5" />
            {enablingWeather ? 'Wetter wird geladen …' : 'Wetter einschalten'}
          </button>
        </div>
      )}

      <QuickLogSheet
        open={quickLogMode !== null}
        initialMode={quickLogMode ?? 'text'}
        onClose={() => setQuickLogMode(null)}
      />

      <MealDetailSheet
        meal={selectedMeal}
        onClose={() => setSelectedMealId(null)}
      />
    </Page>
  )
}
