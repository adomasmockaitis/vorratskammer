import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertCircle, ExternalLink, Eye, EyeOff, KeyRound, RotateCcw } from 'lucide-react'
import {
  EMBEDDING_CHAIN,
  TASK_CHAINS,
  getModelStates,
  resetCooldowns,
  subscribeModelState,
  testApiKey,
} from '../../ai/aiRouter'
import { getApiKey, setApiKey } from '../../ai/apiKey'
import { db } from '../../db/db'
import { processQueue } from '../../ml/embeddings'
import { Button, Card, Field, IconButton, Sheet, Toggle, aiErrorText, cx, inputClass, toast } from '../../ui/kit'

const MODEL_GROUPS: { label: string; models: string[] }[] = [
  { label: 'Kreativ', models: Array.from(new Set(TASK_CHAINS.kreativ)) },
  { label: 'Schnell', models: Array.from(new Set(TASK_CHAINS.schnell)) },
  { label: 'Bon-Filter', models: Array.from(new Set(TASK_CHAINS.filter)) },
  { label: 'Embeddings', models: Array.from(new Set(EMBEDDING_CHAIN)) },
]

function maskKey(key: string | null): string {
  if (!key) return 'Kein Key gespeichert'
  const clean = key.trim()
  if (clean.length <= 4) return '••••'
  return `••••••••${clean.slice(-4)}`
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(1, Math.ceil(ms / 1000))
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function AiSection({
  showModelBadge,
  onToggleBadge,
}: {
  showModelBadge: boolean
  onToggleBadge: (v: boolean) => void
}) {
  const [storedKey, setStoredKey] = useState<string | null>(() => getApiKey())
  const [sheetOpen, setSheetOpen] = useState(false)
  const [keyDraft, setKeyDraft] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const [keyError, setKeyError] = useState<string | null>(null)

  const [, setStateRev] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const queueCount = useLiveQuery(() => db.embeddingQueue.count(), []) ?? 0
  const [learning, setLearning] = useState(false)

  useEffect(() => {
    const unsub = subscribeModelState(() => {
      setStateRev((n) => n + 1)
      setNow(Date.now())
    })
    return () => {
      unsub()
    }
  }, [])

  const states = getModelStates()
  const hasActiveCooldown = MODEL_GROUPS.some((g) =>
    g.models.some((m) => {
      const until = states[m]?.cooldownUntil
      return !!until && until > now
    }),
  )

  useEffect(() => {
    if (!hasActiveCooldown) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [hasActiveCooldown])

  const openKeySheet = () => {
    setKeyDraft(getApiKey() ?? '')
    setShowKey(false)
    setKeyError(null)
    setSheetOpen(true)
  }

  const handleSaveKey = async () => {
    const trimmed = keyDraft.trim()
    if (!trimmed) {
      setKeyError('Bitte trag einen API-Key ein.')
      return
    }
    setTesting(true)
    setKeyError(null)
    try {
      const res = await testApiKey(trimmed)
      if (res.ok) {
        setApiKey(trimmed)
        setStoredKey(trimmed)
        setSheetOpen(false)
        toast('API-Key gespeichert')
      } else {
        setKeyError(res.message)
      }
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setTesting(false)
    }
  }

  const handleResetCooldowns = () => {
    resetCooldowns()
    setNow(Date.now())
    toast('Cooldowns zurückgesetzt')
  }

  const handleProcessQueue = async () => {
    if (learning) return
    setLearning(true)
    try {
      const done = await processQueue()
      if (done > 0) {
        toast(`${done} ${done === 1 ? 'Eintrag' : 'Einträge'} eingelernt`)
      } else if (queueCount > 0) {
        toast('0 Einträge eingelernt – prüfe API-Key oder Verbindung.', 'info')
      } else {
        toast('0 offene Einträge – alles eingelernt', 'info')
      }
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setLearning(false)
    }
  }

  return (
    <>
      <Card className="space-y-4 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-bold">Gemini API-Key</p>
            <p className="num mt-0.5 text-[13px] text-ink-3">{maskKey(storedKey)}</p>
          </div>
          <Button type="button" variant="soft" size="sm" icon={<KeyRound className="size-3.5" />} onClick={openKeySheet}>
            Key ändern
          </Button>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
          <div className="min-w-0">
            <p className="text-[14px] font-semibold">Modell-Hinweis anzeigen</p>
            <p className="text-[12px] text-ink-3">Zeigt kurz, welches Modell geantwortet hat</p>
          </div>
          <Toggle checked={showModelBadge} onChange={onToggleBadge} label="Modell-Hinweis anzeigen" />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
          <div className="min-w-0">
            <p className="text-[14px] font-semibold">Embedding-Queue</p>
            <p className="text-[12px] text-ink-3">
              <span className="num font-semibold text-ink-2">{queueCount}</span>{' '}
              {queueCount === 1 ? 'offener Eintrag' : 'offene Einträge'}
            </p>
          </div>
          <Button
            type="button"
            variant="soft"
            size="sm"
            loading={learning}
            onClick={() => void handleProcessQueue()}
          >
            Jetzt einlernen
          </Button>
        </div>

        <div className="space-y-4 border-t border-line pt-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[14px] font-bold">Modell-Status</p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              icon={<RotateCcw className="size-3.5" />}
              onClick={handleResetCooldowns}
            >
              Cooldowns zurücksetzen
            </Button>
          </div>

          {MODEL_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1.5">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-ink-3">{group.label}</p>
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card-2/60">
                {group.models.map((model) => {
                  const st = states[model]
                  const activeCooldown = !!st?.cooldownUntil && st.cooldownUntil > now
                  const unavailable = activeCooldown && st?.reason === 'nicht verfügbar'
                  const okCount = st?.okCount ?? 0

                  return (
                    <div key={`${group.label}-${model}`} className="flex items-center justify-between gap-3 px-3 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-[13px] font-medium text-ink">{model}</span>
                        <span className="num shrink-0 text-[11px] text-ink-3">{okCount} OK</span>
                      </div>
                      <span className="flex shrink-0 items-center gap-1.5 text-[12px] font-semibold">
                        <span
                          className={cx(
                            'size-2 rounded-full',
                            unavailable ? 'bg-ink-3' : activeCooldown ? 'bg-amber' : 'bg-sage',
                          )}
                        />
                        {unavailable ? (
                          <span className="text-ink-3">nicht verfügbar</span>
                        ) : activeCooldown && st?.cooldownUntil ? (
                          <span className="num text-amber">Cooldown noch {formatCountdown(st.cooldownUntil - now)}</span>
                        ) : (
                          <span className="text-sage">bereit</span>
                        )}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="API-Key ändern"
        footer={
          <div className="flex gap-2.5">
            <Button type="button" variant="ghost" className="flex-1" onClick={() => setSheetOpen(false)}>
              Abbrechen
            </Button>
            <Button type="button" className="flex-1" loading={testing} onClick={() => void handleSaveKey()}>
              Key testen & speichern
            </Button>
          </div>
        }
      >
        <div className="space-y-4 pt-2">
          <Field label="Google Gemini API-Key" hint="Bleibt nur lokal auf diesem Gerät.">
            <div className="relative flex items-center">
              <input
                type={showKey ? 'text' : 'password'}
                value={keyDraft}
                onChange={(e) => {
                  setKeyDraft(e.target.value)
                  setKeyError(null)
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

          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="tap inline-flex items-center gap-1.5 text-[13px] font-semibold text-terra"
          >
            Key bei Google AI Studio öffnen
            <ExternalLink className="size-3.5" />
          </a>

          {keyError && (
            <div className="flex items-start gap-2.5 rounded-2xl bg-berry/10 px-3.5 py-2.5 text-[13px] font-medium text-berry">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <p>{keyError}</p>
            </div>
          )}
        </div>
      </Sheet>
    </>
  )
}
