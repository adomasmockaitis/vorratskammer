import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Camera, Mic, MicOff, Minus, Plus, RotateCcw, Square } from 'lucide-react'
import { quickLog } from '../../ai/tasks'
import { db } from '../../db/db'
import { SLOT_LABELS, SLOT_ORDER, slotForTime, todayISO } from '../../lib/dates'
import { compressImage } from '../../lib/image'
import { addMacros, lookupPer100, multiplyMacros, roundMacros, scaleNutrition } from '../../lib/nutrition'
import { recorderSupported, speechSupported, startDictation, startRecording } from '../../lib/speech'
import { EMPTY_MACROS, type Macros, type MealSlot, type Nutrition100 } from '../../types'
import { Button, Field, IconButton, Segmented, Sheet, aiErrorText, cx, inputClass, toast } from '../../ui/kit'

export type QuickLogMode = 'text' | 'foto' | 'sprache'

interface QuickLogSheetProps {
  open: boolean
  initialMode: QuickLogMode
  onClose: () => void
}

interface EditableItem {
  id: string
  name: string
  grams: number
  gramsText: string
  origGrams: number
  per100?: Nutrition100
  aiMacros: Macros
  exact: boolean
}

const CONFIDENCE_BADGE: Record<'hoch' | 'mittel' | 'niedrig', { label: string; cls: string }> = {
  hoch: { label: 'Sicherheit: hoch', cls: 'bg-sage-soft text-sage' },
  mittel: { label: 'Sicherheit: mittel', cls: 'bg-amber-soft text-amber' },
  niedrig: { label: 'Sicherheit: niedrig', cls: 'bg-berry/10 text-berry' },
}

function calcItemMacros(item: EditableItem): Macros {
  if (item.per100) return scaleNutrition(item.per100, item.grams)
  if (item.origGrams > 0) return multiplyMacros(item.aiMacros, item.grams / item.origGrams)
  return item.grams > 0 ? item.aiMacros : EMPTY_MACROS
}

function formatTimer(sec: number) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function QuickLogSheet({ open, initialMode, onClose }: QuickLogSheetProps) {
  const [mode, setMode] = useState<QuickLogMode>(initialMode)
  const [step, setStep] = useState<'input' | 'result'>('input')

  // Text + Diktat
  const [text, setText] = useState('')
  const [dictating, setDictating] = useState(false)
  const dictationStopRef = useRef<(() => void) | null>(null)
  const dictationPrefixRef = useRef('')

  // Foto
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null)
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Sprache (MediaRecorder)
  const [recording, setRecording] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null)
  const recorderRef = useRef<{ stop: () => Promise<Blob> } | null>(null)
  const timerRef = useRef<number | null>(null)

  // Analyse + Speichern
  const [analyzing, setAnalyzing] = useState(false)
  const [saving, setSaving] = useState(false)

  // Ergebnis
  const [title, setTitle] = useState('')
  const [confidence, setConfidence] = useState<'hoch' | 'mittel' | 'niedrig'>('mittel')
  const [slot, setSlot] = useState<MealSlot>(() => slotForTime())
  const [portions, setPortions] = useState(1)
  const [items, setItems] = useState<EditableItem[]>([])
  const [fallbackTotal, setFallbackTotal] = useState<Macros>(EMPTY_MACROS)

  function stopDictation() {
    dictationStopRef.current?.()
    dictationStopRef.current = null
    setDictating(false)
  }

  function abortRecording() {
    if (timerRef.current != null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    const rec = recorderRef.current
    recorderRef.current = null
    setRecording(false)
    if (rec) rec.stop().catch(() => {})
  }

  // Beim Öffnen alles zurücksetzen und initialMode übernehmen
  useEffect(() => {
    if (open) {
      setMode(initialMode)
      setStep('input')
      setText('')
      setPhotoBlob(null)
      setAudioBlob(null)
      setElapsedSec(0)
      setAnalyzing(false)
      setSaving(false)
      setTitle('')
      setConfidence('mittel')
      setSlot(slotForTime())
      setPortions(1)
      setItems([])
      setFallbackTotal(EMPTY_MACROS)
    } else {
      stopDictation()
      abortRecording()
    }
  }, [open, initialMode])

  // Unmount-Cleanup
  useEffect(() => {
    return () => {
      stopDictation()
      abortRecording()
    }
  }, [])

  // Object-URLs für Foto- und Audio-Vorschau verwalten
  useEffect(() => {
    if (!photoBlob) {
      setPhotoPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(photoBlob)
    setPhotoPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [photoBlob])

  useEffect(() => {
    if (!audioBlob) {
      setAudioPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(audioBlob)
    setAudioPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [audioBlob])

  function switchMode(next: QuickLogMode) {
    if (next === mode) return
    stopDictation()
    abortRecording()
    setMode(next)
  }

  function handleToggleDictation() {
    if (dictating) {
      stopDictation()
      return
    }
    dictationPrefixRef.current = text.trim()
    setDictating(true)
    dictationStopRef.current = startDictation(
      (spoken) => {
        const prefix = dictationPrefixRef.current
        setText([prefix, spoken].filter(Boolean).join(' '))
      },
      () => {
        dictationStopRef.current = null
        setDictating(false)
      },
      (err) => {
        if (err !== 'aborted') toast('Diktat konnte nicht gestartet werden.', 'error')
      },
    )
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPhotoBlob(file)
  }

  async function handleToggleRecording() {
    if (recording) {
      if (timerRef.current != null) {
        window.clearInterval(timerRef.current)
        timerRef.current = null
      }
      const rec = recorderRef.current
      recorderRef.current = null
      setRecording(false)
      if (!rec) return
      try {
        const blob = await rec.stop()
        if (blob.size > 0) setAudioBlob(blob)
      } catch {
        toast('Aufnahme konnte nicht gespeichert werden.', 'error')
      }
      return
    }

    setAudioBlob(null)
    setElapsedSec(0)
    try {
      const rec = await startRecording(60_000)
      recorderRef.current = rec
      setRecording(true)
      const startedAt = Date.now()
      timerRef.current = window.setInterval(() => {
        const sec = Math.min(60, Math.floor((Date.now() - startedAt) / 1000))
        setElapsedSec(sec)
        if (sec >= 60 && recorderRef.current) {
          if (timerRef.current != null) {
            window.clearInterval(timerRef.current)
            timerRef.current = null
          }
          const active = recorderRef.current
          recorderRef.current = null
          setRecording(false)
          active
            .stop()
            .then((blob) => {
              if (blob.size > 0) setAudioBlob(blob)
            })
            .catch(() => {})
        }
      }, 250)
    } catch {
      toast('Mikrofon-Zugriff wurde abgelehnt oder fehlt.', 'error')
    }
  }

  const canAnalyze =
    !analyzing &&
    !recording &&
    ((mode === 'text' && text.trim().length > 0) ||
      (mode === 'foto' && photoBlob != null) ||
      (mode === 'sprache' && audioBlob != null))

  async function handleAnalyze() {
    stopDictation()
    setAnalyzing(true)
    try {
      const res = await quickLog(
        mode === 'text'
          ? { text: text.trim() }
          : mode === 'foto'
            ? { image: photoBlob! }
            : { audio: audioBlob! },
      )
      const enriched: EditableItem[] = await Promise.all(
        (res.items ?? []).map(async (item, idx) => {
          const origGrams = Math.max(0, Number(item.grams) || 0)
          const hit = await lookupPer100(item.name)
          return {
            id: `${idx}-${item.name}`,
            name: item.name,
            grams: origGrams,
            gramsText: String(Math.round(origGrams)),
            origGrams,
            per100: hit?.per100,
            aiMacros: item.aiMacros ?? EMPTY_MACROS,
            exact: !!hit,
          }
        }),
      )
      setTitle(res.title?.trim() || 'Mahlzeit')
      setConfidence(res.confidence ?? 'mittel')
      setSlot(slotForTime())
      setPortions(1)
      setItems(enriched)
      setFallbackTotal(res.total ?? EMPTY_MACROS)
      setStep('result')
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setAnalyzing(false)
    }
  }

  const totalMacros = useMemo(() => {
    const base =
      items.length > 0
        ? items.reduce((acc, item) => addMacros(acc, calcItemMacros(item)), EMPTY_MACROS)
        : fallbackTotal
    return roundMacros(multiplyMacros(base, portions))
  }, [items, fallbackTotal, portions])

  function handleGramsChange(id: string, raw: string) {
    const parsed = Math.max(0, Number(raw.replace(',', '.')) || 0)
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, gramsText: raw, grams: parsed } : it)),
    )
  }

  function stepPortions(delta: number) {
    setPortions((p) => Math.min(10, Math.max(0.5, Math.round((p + delta) * 10) / 10)))
  }

  async function handleSave() {
    setSaving(true)
    try {
      let photoId: number | undefined
      if (mode === 'foto' && photoBlob) {
        const compressed = await compressImage(photoBlob)
        photoId = await db.photos.add({ blob: compressed, createdAt: Date.now() })
      }
      await db.meals.add({
        date: todayISO(),
        slot,
        loggedAt: Date.now(),
        title: title.trim() || 'Mahlzeit',
        portions,
        macros: totalMacros,
        ...(photoId != null ? { photoId } : {}),
        source: mode,
      })
      toast('Eingetragen')
      onClose()
    } catch {
      toast('Mahlzeit konnte nicht gespeichert werden.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const hasSpeech = speechSupported()
  const hasRecorder = recorderSupported()
  const confStyle = CONFIDENCE_BADGE[confidence]

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={step === 'input' ? 'Schnell eintragen' : 'Passt das so?'}
      footer={
        step === 'input' ? (
          <Button className="w-full" loading={analyzing} disabled={!canAnalyze} onClick={handleAnalyze}>
            Analysieren
          </Button>
        ) : (
          <div className="flex gap-2.5">
            <Button variant="soft" onClick={() => setStep('input')} disabled={saving}>
              Zurück
            </Button>
            <Button className="flex-1" loading={saving} onClick={handleSave}>
              Eintragen
            </Button>
          </div>
        )
      }
    >
      {step === 'input' ? (
        <div className="space-y-4 pt-1">
          <Segmented
            value={mode}
            onChange={switchMode}
            options={[
              { value: 'text', label: 'Text' },
              { value: 'foto', label: 'Foto' },
              { value: 'sprache', label: 'Sprache' },
            ]}
          />

          {mode === 'text' && (
            <div className="space-y-3">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Was hast du gegessen?"
                rows={4}
                className="min-h-[120px] w-full resize-none rounded-2xl border border-line bg-card p-4 text-[15px] text-ink placeholder:text-ink-3 outline-none focus:border-terra"
              />
              {hasSpeech && (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant={dictating ? 'primary' : 'soft'}
                    icon={dictating ? <MicOff className="size-4" /> : <Mic className="size-4" />}
                    onClick={handleToggleDictation}
                  >
                    {dictating ? 'Diktat stoppen' : 'Diktieren'}
                  </Button>
                </div>
              )}
            </div>
          )}

          {mode === 'foto' && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
              {photoPreviewUrl ? (
                <div className="space-y-3">
                  <img
                    src={photoPreviewUrl}
                    alt="Vorschau der Mahlzeit"
                    className="max-h-60 w-full rounded-2xl border border-line object-cover"
                  />
                  <Button
                    type="button"
                    variant="soft"
                    size="sm"
                    icon={<Camera className="size-4" />}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full"
                  >
                    Anderes Foto wählen
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="tap flex w-full flex-col items-center justify-center gap-2.5 rounded-card border border-dashed border-line bg-card px-6 py-10 text-center"
                >
                  <div className="grid size-14 place-items-center rounded-2xl bg-terra-soft text-terra">
                    <Camera className="size-6" />
                  </div>
                  <div>
                    <p className="text-[15px] font-bold text-ink">Foto aufnehmen oder wählen</p>
                    <p className="mt-0.5 text-[13px] text-ink-3">Teller oder Verpackung ablichten</p>
                  </div>
                </button>
              )}
            </div>
          )}

          {mode === 'sprache' && (
            <div className="space-y-4">
              {!hasRecorder ? (
                <div className="rounded-card border border-line bg-card p-4 text-center">
                  <p className="text-[14px] font-semibold text-ink">
                    Audioaufnahme wird von diesem Browser nicht unterstützt.
                  </p>
                  <p className="mt-1 text-[13px] text-ink-3">
                    Du kannst deine Mahlzeit stattdessen einfach als Text eingeben.
                  </p>
                  <Button
                    type="button"
                    variant="soft"
                    size="sm"
                    className="mt-3"
                    onClick={() => switchMode('text')}
                  >
                    Zur Texteingabe
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-4 rounded-card border border-line bg-card px-4 py-6">
                  <button
                    type="button"
                    onClick={handleToggleRecording}
                    aria-label={recording ? 'Aufnahme stoppen' : 'Aufnahme starten'}
                    className={cx(
                      'tap grid size-24 place-items-center rounded-full text-white shadow-card transition-colors',
                      recording ? 'bg-berry animate-pulse' : 'bg-terra',
                    )}
                  >
                    {recording ? <Square className="size-8 fill-current" /> : <Mic className="size-9" />}
                  </button>
                  <div className="text-center">
                    <p className="num text-[24px] font-bold text-ink">{formatTimer(elapsedSec)}</p>
                    <p className="mt-0.5 text-[13px] text-ink-3">
                      {recording
                        ? 'Tippen zum Stoppen (max. 60 s)'
                        : audioBlob
                          ? 'Aufnahme bereit zur Analyse'
                          : 'Tippen und kurz erzählen, was du gegessen hast'}
                    </p>
                  </div>
                  {audioPreviewUrl && !recording && (
                    <div className="w-full space-y-2 pt-1">
                      <audio controls src={audioPreviewUrl} className="w-full" />
                      <div className="flex justify-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          icon={<RotateCcw className="size-3.5" />}
                          onClick={handleToggleRecording}
                        >
                          Neu aufnehmen
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4 pt-1">
          <Field label="Titel">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Name der Mahlzeit"
              className={inputClass}
            />
          </Field>

          <div className="rounded-card border border-line bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="num text-[22px] font-bold text-ink">{totalMacros.kcal} kcal</span>
              <span className={cx('rounded-full px-2.5 py-1 text-[11px] font-semibold', confStyle.cls)}>
                {confStyle.label}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-card-2 px-2 py-2">
                <p className="text-[11px] text-ink-3">Protein</p>
                <p className="num text-[14px] font-bold text-sage">{totalMacros.protein} g</p>
              </div>
              <div className="rounded-xl bg-card-2 px-2 py-2">
                <p className="text-[11px] text-ink-3">Kohlenh.</p>
                <p className="num text-[14px] font-bold text-amber">{totalMacros.carbs} g</p>
              </div>
              <div className="rounded-xl bg-card-2 px-2 py-2">
                <p className="text-[11px] text-ink-3">Fett</p>
                <p className="num text-[14px] font-bold text-berry">{totalMacros.fat} g</p>
              </div>
              <div className="rounded-xl bg-card-2 px-2 py-2">
                <p className="text-[11px] text-ink-3">Ballastst.</p>
                <p className="num text-[14px] font-bold text-ink-2">{totalMacros.fiber} g</p>
              </div>
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[13px] font-semibold text-ink-2">Mahlzeit</p>
            <Segmented
              value={slot}
              onChange={setSlot}
              options={SLOT_ORDER.map((s) => ({
                value: s,
                label: <span className="truncate px-1 text-[12px] sm:text-[13px]">{SLOT_LABELS[s]}</span>,
              }))}
            />
          </div>

          <div className="flex items-center justify-between rounded-card border border-line bg-card px-4 py-3">
            <span className="text-[14px] font-semibold text-ink">Portionen</span>
            <div className="flex items-center gap-2">
              <IconButton
                type="button"
                label="Weniger Portionen"
                onClick={() => stepPortions(-0.5)}
                disabled={portions <= 0.5}
                className="size-9 disabled:opacity-40"
              >
                <Minus className="size-4" />
              </IconButton>
              <span className="num w-10 text-center text-[15px] font-bold text-ink">
                {String(portions).replace('.', ',')}
              </span>
              <IconButton
                type="button"
                label="Mehr Portionen"
                onClick={() => stepPortions(0.5)}
                disabled={portions >= 10}
                className="size-9 disabled:opacity-40"
              >
                <Plus className="size-4" />
              </IconButton>
            </div>
          </div>

          {items.length > 0 && (
            <div className="space-y-2">
              <p className="text-[13px] font-semibold text-ink-2">Bestandteile</p>
              {items.map((item) => {
                const m = roundMacros(calcItemMacros(item))
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[14px] font-semibold text-ink">{item.name}</span>
                        <span
                          className={cx(
                            'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                            item.exact ? 'bg-sage-soft text-sage' : 'bg-amber-soft text-amber',
                          )}
                        >
                          {item.exact ? 'genau' : 'geschätzt'}
                        </span>
                      </div>
                      <p className="num mt-0.5 text-[12px] text-ink-3">
                        {m.kcal} kcal · {m.protein} g P
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        value={item.gramsText}
                        onChange={(e) => handleGramsChange(item.id, e.target.value)}
                        aria-label={`Gramm für ${item.name}`}
                        className="num h-9 w-20 rounded-xl border border-line bg-bg px-2.5 text-right text-[14px] font-semibold text-ink outline-none focus:border-terra"
                      />
                      <span className="text-[13px] text-ink-3">g</span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </Sheet>
  )
}
