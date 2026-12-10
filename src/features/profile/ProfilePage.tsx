import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, CloudSun, Flame, Monitor, Moon, RotateCcw, Salad, Sparkles, Sun, Utensils } from 'lucide-react'
import { MEASURING_TOOLS, applianceLabel } from '../../app/constants'
import { updateProfile, useProfile } from '../../app/useProfile'
import { computeMacroGoals } from '../../lib/macros'
import { cachedWeather, disableWeather, getWeather, weatherEnabled, type WeatherNow } from '../../lib/weather'
import type { BodyData, Macros, UserProfile } from '../../types'
import { Button, Card, Page, PageHeader, SectionTitle, Segmented, Sheet, Skeleton, Toggle, aiErrorText, toast } from '../../ui/kit'
import {
  ApplianceSelector,
  DEFAULT_BODY,
  DietEditor,
  MacroGoalEditor,
  MeasuringToolSelector,
} from '../onboarding/parts'
import { AiSection } from './AiSection'
import { DataSection } from './DataSection'

export default function ProfilePage() {
  const navigate = useNavigate()
  const profile = useProfile()

  const [weatherOn, setWeatherOn] = useState(() => weatherEnabled())
  const [weather, setWeather] = useState<WeatherNow | null>(() => (weatherEnabled() ? cachedWeather() : null))
  const [weatherLoading, setWeatherLoading] = useState(false)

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

  const [kitchenOpen, setKitchenOpen] = useState(false)
  const [appliancesDraft, setAppliancesDraft] = useState<string[]>([])
  const [toolsDraft, setToolsDraft] = useState<string[]>([])
  const [savingKitchen, setSavingKitchen] = useState(false)

  const [macrosOpen, setMacrosOpen] = useState(false)
  const [trackingDraft, setTrackingDraft] = useState(false)
  const [bodyDraft, setBodyDraft] = useState<BodyData>(DEFAULT_BODY)
  const [goalsDraft, setGoalsDraft] = useState<Macros>(() => computeMacroGoals(DEFAULT_BODY))
  const [savingMacros, setSavingMacros] = useState(false)

  const [dietOpen, setDietOpen] = useState(false)
  const [dietDraft, setDietDraft] = useState<string[]>([])
  const [dislikesDraft, setDislikesDraft] = useState<string[]>([])
  const [savingDiet, setSavingDiet] = useState(false)

  if (!profile) {
    return (
      <Page>
        <PageHeader eyebrow="Einstellungen" title="Profil" />
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-44" />
        </div>
      </Page>
    )
  }

  const openKitchenSheet = () => {
    setAppliancesDraft(profile.appliances ?? [])
    setToolsDraft(profile.measuringTools ?? [])
    setKitchenOpen(true)
  }

  const saveKitchen = async () => {
    setSavingKitchen(true)
    try {
      await updateProfile({ appliances: appliancesDraft, measuringTools: toolsDraft })
      setKitchenOpen(false)
      toast('Küche aktualisiert')
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setSavingKitchen(false)
    }
  }

  const openMacrosSheet = () => {
    const initialBody = profile.body ?? DEFAULT_BODY
    setTrackingDraft(profile.trackingEnabled)
    setBodyDraft(initialBody)
    setGoalsDraft(profile.macroGoals ?? computeMacroGoals(initialBody))
    setMacrosOpen(true)
  }

  const saveMacros = async () => {
    setSavingMacros(true)
    try {
      await updateProfile({
        trackingEnabled: trackingDraft,
        body: trackingDraft ? bodyDraft : profile.body,
        macroGoals: trackingDraft ? goalsDraft : profile.macroGoals,
      })
      setMacrosOpen(false)
      toast('Makro-Ziele gespeichert')
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setSavingMacros(false)
    }
  }

  const openDietSheet = () => {
    setDietDraft(profile.diet ?? [])
    setDislikesDraft(profile.dislikes ?? [])
    setDietOpen(true)
  }

  const saveDiet = async () => {
    setSavingDiet(true)
    try {
      await updateProfile({ diet: dietDraft, dislikes: dislikesDraft })
      setDietOpen(false)
      toast('Ernährung aktualisiert')
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setSavingDiet(false)
    }
  }

  const handleRestartOnboarding = async () => {
    try {
      await updateProfile({ onboardingDone: false })
    } catch (e) {
      toast(aiErrorText(e), 'error')
    }
  }

  const handleWeatherToggle = async (next: boolean) => {
    if (!next) {
      disableWeather()
      setWeatherOn(false)
      setWeather(null)
      toast('Wetter-Kontext deaktiviert', 'info')
      return
    }
    setWeatherLoading(true)
    try {
      const w = await getWeather(true)
      if (w) {
        setWeatherOn(true)
        setWeather(w)
        toast(`Wetter aktiv: ${w.tempC} °C, ${w.label}`)
      } else {
        setWeatherOn(weatherEnabled())
        toast('Wetter konnte nicht geladen werden.', 'error')
      }
    } catch {
      setWeatherOn(weatherEnabled())
      toast('Standortberechtigung wurde abgelehnt oder ist nicht verfügbar.', 'error')
    } finally {
      setWeatherLoading(false)
    }
  }

  const applianceLabels = profile.appliances.map(applianceLabel)
  const toolLabels = MEASURING_TOOLS.filter((t) => profile.measuringTools.includes(t.id)).map((t) => t.label)
  const macroSummary = profile.macroGoals

  return (
    <Page>
      <PageHeader eyebrow="Einstellungen" title="Profil" />

      <div className="space-y-3">
        <Card onClick={openKitchenSheet} className="flex items-center justify-between gap-3 p-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-terra-soft text-terra">
              <Utensils className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[15px] font-bold">Küche & Utensilien</p>
              <p className="truncate text-[13px] text-ink-3">
                {applianceLabels.length ? applianceLabels.join(', ') : 'Keine Geräte'}
                {toolLabels.length ? ` · ${toolLabels.join(', ')}` : ' · Tasse / EL / TL'}
              </p>
            </div>
          </div>
          <ChevronRight className="size-5 shrink-0 text-ink-3" />
        </Card>

        <Card onClick={openMacrosSheet} className="flex items-center justify-between gap-3 p-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sage-soft text-sage">
              <Flame className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[15px] font-bold">Makro-Ziele</p>
              {profile.trackingEnabled && macroSummary ? (
                <p className="num truncate text-[13px] text-ink-3">
                  {macroSummary.kcal} kcal · {macroSummary.protein} g P · {macroSummary.carbs} g C · {macroSummary.fat} g F
                </p>
              ) : (
                <p className="text-[13px] text-ink-3">Tracking ist aus</p>
              )}
            </div>
          </div>
          <ChevronRight className="size-5 shrink-0 text-ink-3" />
        </Card>

        <Card onClick={openDietSheet} className="flex items-center justify-between gap-3 p-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-amber-soft text-amber">
              <Salad className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[15px] font-bold">Ernährung & Abneigungen</p>
              <p className="truncate text-[13px] text-ink-3">
                {profile.diet.length ? profile.diet.join(', ') : 'Keine Vorgaben'}
                {profile.dislikes.length ? ` · Ohne ${profile.dislikes.join(', ')}` : ''}
              </p>
            </div>
          </div>
          <ChevronRight className="size-5 shrink-0 text-ink-3" />
        </Card>
      </div>

      <SectionTitle>Geschmack & Kontext</SectionTitle>
      <div className="space-y-3">
        <Card className="p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sage-soft text-sage">
                <CloudSun className="size-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-bold">Wetter als Kontext</p>
                {weatherOn && (
                  <p className="num truncate text-[13px] font-semibold text-sage">
                    {weather
                      ? `${weather.tempC} °C, ${weather.label}`
                      : weatherLoading
                        ? 'Wetter wird geladen …'
                        : 'Aktiv'}
                  </p>
                )}
              </div>
            </div>
            <Toggle
              checked={weatherOn}
              onChange={(v) => void handleWeatherToggle(v)}
              label="Wetter als Kontext"
            />
          </div>
          <p className="mt-2.5 text-[12px] text-ink-3">
            Standort wird nur grob genutzt und bleibt auf dem Gerät.
          </p>
        </Card>

        <Button
          type="button"
          variant="soft"
          className="w-full"
          icon={<Sparkles className="size-4" />}
          onClick={() => navigate('/swipe')}
        >
          Geschmacks-Swipe nochmal machen
        </Button>
      </div>

      <SectionTitle>KI & Modelle</SectionTitle>
      <AiSection
        showModelBadge={profile.showModelBadge}
        onToggleBadge={(v) => void updateProfile({ showModelBadge: v })}
      />

      <SectionTitle>Darstellung</SectionTitle>
      <Card className="p-4">
        <Segmented<UserProfile['theme']>
          value={profile.theme}
          onChange={(theme) => void updateProfile({ theme })}
          options={[
            {
              value: 'light',
              label: (
                <span className="flex items-center gap-1.5">
                  <Sun className="size-4" />
                  Hell
                </span>
              ),
            },
            {
              value: 'dark',
              label: (
                <span className="flex items-center gap-1.5">
                  <Moon className="size-4" />
                  Dunkel
                </span>
              ),
            },
            {
              value: 'system',
              label: (
                <span className="flex items-center gap-1.5">
                  <Monitor className="size-4" />
                  System
                </span>
              ),
            },
          ]}
        />
      </Card>

      <SectionTitle>Daten</SectionTitle>
      <DataSection lastBackupAt={profile.lastBackupAt} />

      <div className="mt-6">
        <Button
          type="button"
          variant="soft"
          className="w-full"
          icon={<RotateCcw className="size-4" />}
          onClick={() => void handleRestartOnboarding()}
        >
          Onboarding nochmal starten
        </Button>
      </div>

      <footer className="pt-8 pb-4 text-center text-[12px] font-medium text-ink-3">Vorratskammer · Phase 1</footer>

      <Sheet
        open={kitchenOpen}
        onClose={() => setKitchenOpen(false)}
        title="Küche & Utensilien"
        footer={
          <div className="flex gap-2.5">
            <Button type="button" variant="ghost" className="flex-1" onClick={() => setKitchenOpen(false)}>
              Abbrechen
            </Button>
            <Button type="button" className="flex-1" loading={savingKitchen} onClick={() => void saveKitchen()}>
              Speichern
            </Button>
          </div>
        }
      >
        <div className="space-y-6 pt-2">
          <div>
            <p className="mb-2.5 text-[14px] font-bold text-ink">Geräte</p>
            <ApplianceSelector value={appliancesDraft} onChange={setAppliancesDraft} />
          </div>
          <div>
            <p className="mb-2.5 text-[14px] font-bold text-ink">Messwerkzeuge</p>
            <MeasuringToolSelector value={toolsDraft} onChange={setToolsDraft} />
          </div>
        </div>
      </Sheet>

      <Sheet
        open={macrosOpen}
        onClose={() => setMacrosOpen(false)}
        title="Makro-Ziele"
        footer={
          <div className="flex gap-2.5">
            <Button type="button" variant="ghost" className="flex-1" onClick={() => setMacrosOpen(false)}>
              Abbrechen
            </Button>
            <Button type="button" className="flex-1" loading={savingMacros} onClick={() => void saveMacros()}>
              Speichern
            </Button>
          </div>
        }
      >
        <div className="space-y-4 pt-2">
          <Card className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="text-[15px] font-bold">Kalorien & Makros tracken</p>
              <p className="text-[13px] text-ink-3">Tagesziele anzeigen und Mahlzeiten loggen</p>
            </div>
            <Toggle checked={trackingDraft} onChange={setTrackingDraft} label="Kalorien und Makros tracken" />
          </Card>

          {trackingDraft && (
            <MacroGoalEditor
              body={bodyDraft}
              goals={goalsDraft}
              onChange={(nextBody, nextGoals) => {
                setBodyDraft(nextBody)
                setGoalsDraft(nextGoals)
              }}
            />
          )}
        </div>
      </Sheet>

      <Sheet
        open={dietOpen}
        onClose={() => setDietOpen(false)}
        title="Ernährung & Abneigungen"
        footer={
          <div className="flex gap-2.5">
            <Button type="button" variant="ghost" className="flex-1" onClick={() => setDietOpen(false)}>
              Abbrechen
            </Button>
            <Button type="button" className="flex-1" loading={savingDiet} onClick={() => void saveDiet()}>
              Speichern
            </Button>
          </div>
        }
      >
        <div className="pt-2">
          <DietEditor
            diet={dietDraft}
            dislikes={dislikesDraft}
            onChange={(nextDiet, nextDislikes) => {
              setDietDraft(nextDiet)
              setDislikesDraft(nextDislikes)
            }}
          />
        </div>
      </Sheet>
    </Page>
  )
}
