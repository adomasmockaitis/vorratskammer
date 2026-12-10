import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChefHat,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { testApiKey } from '../../ai/aiRouter'
import { getApiKey, setApiKey } from '../../ai/apiKey'
import { MEASURING_TOOLS, applianceLabel } from '../../app/constants'
import { updateProfile, useProfile } from '../../app/useProfile'
import { db } from '../../db/db'
import { computeMacroGoals } from '../../lib/macros'
import type { BodyData, Macros } from '../../types'
import { Button, Card, Field, IconButton, Toggle, aiErrorText, cx, inputClass, toast } from '../../ui/kit'
import { SwipeDeck } from '../swipe/SwipeDeck'
import {
  ApplianceSelector,
  DEFAULT_BODY,
  DietEditor,
  MacroGoalEditor,
  MeasuringToolSelector,
  ShelfEditor,
  createDefaultShelf,
  type ShelfDraftItem,
} from './parts'

const STEPS = [
  {
    eyebrow: 'Willkommen',
    title: 'Deine Küche, deine Daten.',
    subtitle: 'Vorratskammer läuft komplett lokal auf deinem Gerät – mit deinem eigenen Gemini-Key.',
  },
  {
    eyebrow: 'KI-Verbindung',
    title: 'Dein Gemini API-Key',
    subtitle: 'Kostenlos bei Google AI Studio erstellen. Der Key bleibt nur lokal in deinem Browser.',
  },
  {
    eyebrow: 'Küche',
    title: 'Was steht bei dir rum?',
    subtitle: 'So schlägt dir die App nur Rezepte vor, die du wirklich kochen kannst.',
  },
  {
    eyebrow: 'Gewürze & Basics',
    title: 'Dein Gewürz- & Saucen-Regal',
    subtitle: 'Hake ab, was meistens da ist. Eigene Klassiker kannst du direkt ergänzen.',
  },
  {
    eyebrow: 'Geschmack',
    title: 'Worauf achtest du beim Essen?',
    subtitle: 'Alles optional – kannst du später im Profil jederzeit anpassen.',
  },
  {
    eyebrow: 'Startprofil',
    title: 'Was magst du so?',
    subtitle: 'Wische dich kurz durch ein paar Gerichte – optional, aber hilft direkt beim Start.',
  },
  {
    eyebrow: 'Ernährungsziele',
    title: 'Kalorien & Makros tracken?',
    subtitle: 'Wenn du magst, berechnen wir dir passende Tagesziele als Orientierung.',
  },
  {
    eyebrow: 'Bereit',
    title: 'Passt so! Alles startklar.',
    subtitle: 'Schau noch einmal kurz drüber, dann kann es losgehen.',
  },
] as const

export default function Onboarding() {
  const profile = useProfile()
  const existingShelf = useLiveQuery(() => db.shelf.toArray(), [])
  const hydrated = useRef(false)

  const [step, setStep] = useState(0)
  const [apiKey, setApiKeyInput] = useState(() => getApiKey() ?? '')
  const [showKey, setShowKey] = useState(false)
  const [testingKey, setTestingKey] = useState(false)
  const [keyVerified, setKeyVerified] = useState(false)
  const [keyStatus, setKeyStatus] = useState<{ ok: boolean; message: string } | null>(null)

  const [appliances, setAppliances] = useState<string[]>(['herd'])
  const [measuringTools, setMeasuringTools] = useState<string[]>([])
  const [shelfItems, setShelfItems] = useState<ShelfDraftItem[]>(() => createDefaultShelf())
  const [diet, setDiet] = useState<string[]>([])
  const [dislikes, setDislikes] = useState<string[]>([])
  const [swipeLikes, setSwipeLikes] = useState<number | null>(null)
  const [trackingEnabled, setTrackingEnabled] = useState(false)
  const [body, setBody] = useState<BodyData>(DEFAULT_BODY)
  const [macroGoals, setMacroGoals] = useState<Macros>(() => computeMacroGoals(DEFAULT_BODY))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (hydrated.current || !profile || existingShelf === undefined) return
    hydrated.current = true
    setAppliances(profile.appliances?.length ? profile.appliances : ['herd'])
    setMeasuringTools(profile.measuringTools ?? [])
    if (existingShelf.length > 0) {
      setShelfItems(existingShelf.map((item) => ({ name: item.name, group: item.group })))
    } else {
      setShelfItems(createDefaultShelf())
    }
    setDiet(profile.diet ?? [])
    setDislikes(profile.dislikes ?? [])
    setTrackingEnabled(profile.trackingEnabled)
    const initialBody = profile.body ?? DEFAULT_BODY
    setBody(initialBody)
    setMacroGoals(profile.macroGoals ?? computeMacroGoals(initialBody))
  }, [profile, existingShelf])

  const handleTestKey = async () => {
    const trimmed = apiKey.trim()
    if (!trimmed) {
      setKeyVerified(false)
      setKeyStatus({ ok: false, message: 'Bitte trag zuerst deinen API-Key ein.' })
      return
    }
    setTestingKey(true)
    setKeyStatus(null)
    try {
      const res = await testApiKey(trimmed)
      if (res.ok) {
        setApiKey(trimmed)
        setKeyVerified(true)
        setKeyStatus({ ok: true, message: 'Verbindung steht – der Key ist gespeichert.' })
      } else {
        setKeyVerified(false)
        setKeyStatus({ ok: false, message: res.message })
      }
    } catch (e) {
      setKeyVerified(false)
      toast(aiErrorText(e), 'error')
    } finally {
      setTestingKey(false)
    }
  }

  const handleFinish = async () => {
    setSaving(true)
    try {
      const deduped = new Map<string, ShelfDraftItem>()
      for (const item of shelfItems) {
        const cleanName = item.name.trim()
        if (!cleanName) continue
        const key = cleanName.toLowerCase()
        if (!deduped.has(key)) {
          deduped.set(key, { name: cleanName, group: item.group })
        }
      }
      const uniqueItems = Array.from(deduped.values())
      const names = uniqueItems.map((i) => i.name)

      await db.transaction('rw', db.shelf, async () => {
        if (names.length > 0) {
          await db.shelf.where('name').anyOf(names).delete()
          await db.shelf.bulkPut(
            uniqueItems.map((item) => ({
              name: item.name,
              group: item.group,
              status: 'ok' as const,
            })),
          )
        }
      })

      await updateProfile({
        onboardingDone: true,
        appliances,
        measuringTools,
        diet,
        dislikes,
        trackingEnabled,
        body: trackingEnabled ? body : profile?.body,
        macroGoals: trackingEnabled ? macroGoals : profile?.macroGoals,
      })
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  const current = STEPS[step]
  const canProceed = step !== 1 || keyVerified

  const applianceLabels = appliances.map(applianceLabel)
  const toolLabels = MEASURING_TOOLS.filter((t) => measuringTools.includes(t.id)).map((t) => t.label)

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 pt-safe pb-safe">
        <header className="flex items-center justify-between pt-6 pb-4">
          <div className="flex items-center gap-1.5" aria-label={`Schritt ${step + 1} von ${STEPS.length}`}>
            {STEPS.map((s, idx) => (
              <span
                key={s.eyebrow}
                className={cx(
                  'h-2 rounded-full transition-all duration-300',
                  idx === step ? 'w-6 bg-terra' : idx < step ? 'w-2 bg-sage' : 'w-2 bg-line',
                )}
              />
            ))}
          </div>
          <span className="num text-[13px] font-semibold text-ink-3">
            Schritt {step + 1} / {STEPS.length}
          </span>
        </header>

        <main key={step} className="animate-rise flex-1 pb-6">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-terra">{current.eyebrow}</p>
          <h1 className="mt-1 text-[28px] leading-tight font-bold">{current.title}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{current.subtitle}</p>

          <div className="mt-6">
            {step === 0 && (
              <div className="space-y-3">
                <Card className="p-5">
                  <div className="mb-4 grid size-12 place-items-center rounded-2xl bg-terra-soft text-terra">
                    <ChefHat className="size-6" />
                  </div>
                  <h2 className="text-[18px] font-bold">Was hast du da?</h2>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">
                    Scanne deinen Vorrat, hake dein Gewürzregal ab und lass dir Rezepte genau für deine Küche vorschlagen.
                  </p>
                </Card>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Card className="p-4">
                    <div className="mb-2.5 flex items-center gap-2 text-sage">
                      <ShieldCheck className="size-4.5" />
                      <span className="text-[14px] font-bold">100 % Local-First</span>
                    </div>
                    <p className="text-[13px] leading-relaxed text-ink-2">
                      Kein Account, keine Cloud. Alle Rezepte, Vorräte und Logs bleiben auf diesem Gerät.
                    </p>
                  </Card>

                  <Card className="p-4">
                    <div className="mb-2.5 flex items-center gap-2 text-terra">
                      <KeyRound className="size-4.5" />
                      <span className="text-[14px] font-bold">Eigener Gemini-Key</span>
                    </div>
                    <p className="text-[13px] leading-relaxed text-ink-2">
                      Du nutzt deinen eigenen kostenlosen Google-Key – direkt von deinem Browser zu Gemini.
                    </p>
                  </Card>
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <Card className="space-y-4 p-4">
                  <Field label="Google Gemini API-Key" hint="Beginnt meistens mit AIza...">
                    <div className="relative flex items-center">
                      <input
                        type={showKey ? 'text' : 'password'}
                        value={apiKey}
                        onChange={(e) => {
                          setApiKeyInput(e.target.value)
                          setKeyVerified(false)
                          setKeyStatus(null)
                        }}
                        placeholder="AIza..."
                        autoComplete="off"
                        spellCheck={false}
                        className={cx(inputClass, 'pr-12')}
                      />
                      <IconButton
                        type="button"
                        label={showKey ? 'Key verbergen' : 'Key anzeigen'}
                        onClick={() => setShowKey((v) => !v)}
                        className="absolute right-1.5 size-9 bg-transparent text-ink-3"
                      >
                        {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </IconButton>
                    </div>
                  </Field>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="tap inline-flex items-center gap-1.5 text-[13px] font-semibold text-terra"
                    >
                      Key bei Google AI Studio holen
                      <ExternalLink className="size-3.5" />
                    </a>

                    <Button type="button" variant="sage" size="sm" loading={testingKey} onClick={() => void handleTestKey()}>
                      Key testen
                    </Button>
                  </div>
                </Card>

                {keyStatus && (
                  <div
                    className={cx(
                      'flex items-start gap-2.5 rounded-2xl px-4 py-3 text-[14px] font-medium',
                      keyStatus.ok ? 'bg-sage-soft text-sage' : 'bg-berry/10 text-berry',
                    )}
                  >
                    {keyStatus.ok ? (
                      <CheckCircle2 className="mt-0.5 size-4.5 shrink-0" />
                    ) : (
                      <AlertCircle className="mt-0.5 size-4.5 shrink-0" />
                    )}
                    <p>{keyStatus.message}</p>
                  </div>
                )}
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <div>
                  <p className="mb-2.5 text-[14px] font-bold text-ink">Geräte</p>
                  <ApplianceSelector value={appliances} onChange={setAppliances} />
                </div>
                <div>
                  <p className="mb-2.5 text-[14px] font-bold text-ink">Messwerkzeuge</p>
                  <MeasuringToolSelector value={measuringTools} onChange={setMeasuringTools} />
                </div>
              </div>
            )}

            {step === 3 && <ShelfEditor value={shelfItems} onChange={setShelfItems} />}

            {step === 4 && (
              <DietEditor
                diet={diet}
                dislikes={dislikes}
                onChange={(nextDiet, nextDislikes) => {
                  setDiet(nextDiet)
                  setDislikes(nextDislikes)
                }}
              />
            )}

            {step === 5 &&
              (swipeLikes === null ? (
                <SwipeDeck
                  compact
                  onDone={(likes) => {
                    setSwipeLikes(likes)
                    setStep(6)
                  }}
                />
              ) : (
                <Card className="space-y-4 p-5 text-center">
                  <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-sage-soft text-sage">
                    <Sparkles className="size-6" />
                  </div>
                  <div>
                    <p className="text-[17px] font-bold">Dein Startprofil steht</p>
                    <p className="mt-1 text-[14px] text-ink-2">
                      <span className="num font-bold text-ink">{swipeLikes}</span>{' '}
                      {swipeLikes === 1 ? 'Gericht' : 'Gerichte'} gemocht
                    </p>
                  </div>
                  <Button type="button" variant="soft" size="sm" onClick={() => setSwipeLikes(null)}>
                    Nochmal swipen
                  </Button>
                </Card>
              ))}

            {step === 6 && (
              <div className="space-y-4">
                <Card className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-[15px] font-bold">Kalorien & Makros tracken</p>
                    <p className="text-[13px] text-ink-3">Tagesziele berechnen und Mahlzeiten loggen</p>
                  </div>
                  <Toggle checked={trackingEnabled} onChange={setTrackingEnabled} label="Kalorien und Makros tracken" />
                </Card>

                {trackingEnabled ? (
                  <MacroGoalEditor
                    body={body}
                    goals={macroGoals}
                    onChange={(nextBody, nextGoals) => {
                      setBody(nextBody)
                      setMacroGoals(nextGoals)
                    }}
                  />
                ) : (
                  <Card className="bg-card-2 p-4 text-[14px] text-ink-2">
                    Kein Problem – du kannst Makro-Tracking jederzeit später im Profil aktivieren.
                  </Card>
                )}
              </div>
            )}

            {step === 7 && (
              <div className="space-y-3">
                <Card className="space-y-3.5 p-4">
                  <div className="flex items-center gap-2 text-sage">
                    <Sparkles className="size-4.5" />
                    <span className="text-[14px] font-bold">Deine Einrichtung</span>
                  </div>

                  <div className="space-y-2.5 text-[14px]">
                    <div className="flex items-start justify-between gap-4 border-b border-line pb-2.5">
                      <span className="text-ink-3">Geräte</span>
                      <span className="text-right font-semibold text-ink">
                        {applianceLabels.length ? applianceLabels.join(', ') : 'Keine gewählt'}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-4 border-b border-line pb-2.5">
                      <span className="text-ink-3">Messwerkzeuge</span>
                      <span className="text-right font-semibold text-ink">
                        {toolLabels.length ? toolLabels.join(', ') : 'Keine (Tasse / EL / TL)'}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-4 border-b border-line pb-2.5">
                      <span className="text-ink-3">Gewürzregal</span>
                      <span className="num text-right font-semibold text-ink">{shelfItems.length} Einträge</span>
                    </div>
                    <div className="flex items-start justify-between gap-4 border-b border-line pb-2.5">
                      <span className="text-ink-3">Ernährung</span>
                      <span className="text-right font-semibold text-ink">{diet.length ? diet.join(', ') : 'Alles erlaubt'}</span>
                    </div>
                    {swipeLikes !== null && (
                      <div className="flex items-start justify-between gap-4 border-b border-line pb-2.5">
                        <span className="text-ink-3">Startprofil</span>
                        <span className="num text-right font-semibold text-ink">{swipeLikes} Likes</span>
                      </div>
                    )}
                    <div className="flex items-start justify-between gap-4">
                      <span className="text-ink-3">Makro-Tracking</span>
                      <span className="num text-right font-semibold text-ink">
                        {trackingEnabled
                          ? `${macroGoals.kcal} kcal · ${macroGoals.protein} g Protein`
                          : 'Ausgeschaltet'}
                      </span>
                    </div>
                  </div>
                </Card>

                {dislikes.length > 0 && (
                  <Card className="p-4 text-[13px] text-ink-2">
                    <span className="font-semibold text-ink">Vermeiden:</span> {dislikes.join(', ')}
                  </Card>
                )}
              </div>
            )}
          </div>
        </main>

        <footer className="sticky bottom-0 flex items-center gap-3 border-t border-line bg-bg/95 py-4 backdrop-blur">
          {step > 0 ? (
            <Button
              type="button"
              variant="ghost"
              icon={<ArrowLeft className="size-4" />}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              Zurück
            </Button>
          ) : (
            <div />
          )}

          {step === 5 && swipeLikes === null ? (
            <Button
              type="button"
              variant="ghost"
              className="ml-auto"
              onClick={() => setStep(6)}
            >
              Überspringen
            </Button>
          ) : step < STEPS.length - 1 ? (
            <Button
              type="button"
              className="ml-auto flex-1 sm:flex-none"
              disabled={!canProceed}
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
            >
              Weiter
              <ArrowRight className="size-4" />
            </Button>
          ) : (
            <Button
              type="button"
              className="ml-auto flex-1 sm:flex-none"
              loading={saving}
              onClick={() => void handleFinish()}
            >
              Los geht&apos;s
              <ArrowRight className="size-4" />
            </Button>
          )}
        </footer>
      </div>
    </div>
  )
}
