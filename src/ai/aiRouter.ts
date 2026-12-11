/**
 * Zentraler Gemini-Router für das Free Tier.
 *
 *  - Aufgaben-spezifische Modell-Ketten (TASK_CHAINS)
 *  - Sofortiges Failover bei 429/503 (kein Retry auf demselben Modell)
 *  - Lokaler Circuit Breaker: Modell wird 5 min auf Cooldown gesetzt (persistiert in localStorage)
 *  - 404 / "not found" → Modell 24 h überspringen (im Konto nicht verfügbar)
 *  - 401/403 / ungültiger Key → sofort abbrechen, kein Failover
 *  - Gemma-Modelle: kein systemInstruction- und kein JSON-Mode-Support → Prompt wird zusammengeführt,
 *    JSON wird robust aus dem Text geparst.
 */

import { getApiKey } from './apiKey'

export type AiTask = 'kreativ' | 'schnell' | 'filter' | 'prospekt' | 'pruefen' | 'embedding'

export const TASK_CHAINS: Record<Exclude<AiTask, 'embedding'>, string[]> = {
  kreativ: [
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.6-flash',
    'gemini-3-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemma-4-31b-it',
    'gemma-4-26b-a4b-it',
  ],
  schnell: [
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemma-4-31b-it',
    'gemma-4-26b-a4b-it',
  ],
  // Prospekt seitenweise lesen: Flash Lite liest einzelne Seiten im Test sehr genau und schnell
  prospekt: [
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.6-flash',
    'gemma-4-31b-it',
  ],
  // Zweiter Durchgang für unstimmige Preise: gründlicheres Modell zuerst
  pruefen: [
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
    'gemini-3.6-flash',
    'gemini-3-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
  ],
  filter: ['gemini-decision-1', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemma-4-31b-it'],
}

export const EMBEDDING_CHAIN = ['gemini-embedding-2', 'gemini-embedding-001']
export const EMBEDDING_DIM = 768

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta'
const COOLDOWN_MS = 5 * 60 * 1000
const UNAVAILABLE_MS = 24 * 60 * 60 * 1000
const STATE_KEY = 'vk.modelState'

// ---------- Fehlerklassen ----------

export class AiKeyError extends Error {
  constructor(msg = 'Der API-Key fehlt oder ist ungültig.') {
    super(msg)
    this.name = 'AiKeyError'
  }
}

export class AiExhaustedError extends Error {
  attempts: AttemptLog[]
  constructor(attempts: AttemptLog[]) {
    super('Gerade sind alle Modelle ausgelastet. Versuch es in ein paar Minuten nochmal.')
    this.name = 'AiExhaustedError'
    this.attempts = attempts
  }
}

export interface AttemptLog {
  model: string
  status: number | 'skip' | 'netz' | 'parse'
  message?: string
}

// ---------- Circuit Breaker ----------

export interface ModelState {
  cooldownUntil?: number
  reason?: string
  lastOkAt?: number
  okCount?: number
  failCount?: number
}

type StateMap = Record<string, ModelState>

function readState(): StateMap {
  try {
    return JSON.parse(localStorage.getItem(STATE_KEY) || '{}') as StateMap
  } catch {
    return {}
  }
}

function writeState(s: StateMap) {
  localStorage.setItem(STATE_KEY, JSON.stringify(s))
  listeners.forEach((l) => l())
}

function patchModel(model: string, patch: Partial<ModelState>) {
  const s = readState()
  s[model] = { ...s[model], ...patch }
  writeState(s)
}

export function isOnCooldown(model: string, now = Date.now()) {
  const until = readState()[model]?.cooldownUntil
  return !!until && until > now
}

export function getModelStates(): StateMap {
  return readState()
}

export function resetCooldowns() {
  const s = readState()
  for (const k of Object.keys(s)) delete s[k].cooldownUntil
  writeState(s)
}

// ---------- Beobachter (für Status-Badge & Profil) ----------

const listeners = new Set<() => void>()
export function subscribeModelState(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

let lastModel: { model: string; task: AiTask; at: number } | null = null
export function getLastModel() {
  return lastModel
}

// ---------- Request-Typen ----------

export type Part =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } }
  | { fileData: { mimeType?: string; fileUri: string } }

export interface GenerateOptions {
  task: Exclude<AiTask, 'embedding'>
  system?: string
  parts: Part[]
  /** JSON-Schema (OpenAPI-Subset) – aktiviert JSON-Mode bei Gemini-Modellen */
  schema?: object
  temperature?: number
  signal?: AbortSignal
}

export interface GenerateResult<T> {
  data: T
  text: string
  model: string
  attempts: AttemptLog[]
}

const isGemma = (m: string) => m.startsWith('gemma')

function buildBody(model: string, o: GenerateOptions) {
  const gemma = isGemma(model)
  let parts = o.parts
  if (gemma) {
    const prefix: string[] = []
    if (o.system) prefix.push(o.system)
    if (o.schema)
      prefix.push(
        'Antworte AUSSCHLIESSLICH mit gültigem JSON (kein Markdown, kein Text davor oder danach), passend zu diesem Schema:\n' +
          JSON.stringify(o.schema),
      )
    if (prefix.length) parts = [{ text: prefix.join('\n\n') }, ...parts]
  }
  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: o.temperature ?? (o.task === 'kreativ' ? 0.9 : 0.2),
      ...(o.schema && !gemma ? { responseMimeType: 'application/json', responseSchema: o.schema } : {}),
    },
  }
  if (o.system && !gemma) body.systemInstruction = { parts: [{ text: o.system }] }
  return body
}

/** Robustes JSON-Parsing: entfernt ```json-Fences und sucht das erste { / [ Objekt. */
export function parseJsonLoose<T>(text: string): T {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim()
  try {
    return JSON.parse(cleaned) as T
  } catch {
    const start = cleaned.search(/[[{]/)
    const end = Math.max(cleaned.lastIndexOf('}'), cleaned.lastIndexOf(']'))
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as T
    throw new Error('Antwort war kein gültiges JSON')
  }
}

async function readError(res: Response) {
  try {
    const j = await res.json()
    return (j?.error?.message as string) || res.statusText
  } catch {
    return res.statusText
  }
}

/**
 * Ein Aufruf = ein logischer Request. Es wird pro Modell genau EIN Versuch gemacht;
 * bei 429/503/Netzfehler/kaputtem JSON geht es sofort zum nächsten Modell der Kette.
 */
export async function generate<T = string>(o: GenerateOptions): Promise<GenerateResult<T>> {
  const key = getApiKey()
  if (!key) throw new AiKeyError()

  const chain = TASK_CHAINS[o.task]
  const attempts: AttemptLog[] = []

  for (const model of chain) {
    if (isOnCooldown(model)) {
      attempts.push({ model, status: 'skip', message: 'Cooldown' })
      continue
    }
    let res: Response
    try {
      res = await fetch(`${API_BASE}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(buildBody(model, o)),
        signal: o.signal,
      })
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      attempts.push({ model, status: 'netz', message: (e as Error).message })
      // Netzfehler betrifft meist alle Modelle – kurz pausieren lohnt nicht, nächstes Modell versuchen
      continue
    }

    if (res.ok) {
      const json = await res.json()
      const cand = json?.candidates?.[0]
      const text: string = (cand?.content?.parts ?? [])
        .filter((p: { thought?: boolean }) => !p.thought)
        .map((p: { text?: string }) => p.text ?? '')
        .join('')
      if (!text) {
        attempts.push({ model, status: 'parse', message: cand?.finishReason || 'leere Antwort' })
        continue
      }
      let data: T
      try {
        data = (o.schema ? parseJsonLoose<T>(text) : (text as unknown as T))
      } catch (e) {
        attempts.push({ model, status: 'parse', message: (e as Error).message })
        continue
      }
      const prev = readState()[model]
      lastModel = { model, task: o.task, at: Date.now() }
      patchModel(model, { lastOkAt: Date.now(), okCount: (prev?.okCount ?? 0) + 1, cooldownUntil: undefined })
      return { data, text, model, attempts }
    }

    const msg = await readError(res)
    attempts.push({ model, status: res.status, message: msg })
    const prev = readState()[model]
    const failCount = (prev?.failCount ?? 0) + 1

    if (res.status === 401 || res.status === 403 || /api key not valid|API_KEY_INVALID/i.test(msg)) {
      throw new AiKeyError()
    }
    if (res.status === 429 || res.status === 503 || res.status === 500) {
      patchModel(model, { cooldownUntil: Date.now() + COOLDOWN_MS, reason: `${res.status}`, failCount })
      continue
    }
    if (res.status === 404 || /not found|not supported|not available/i.test(msg)) {
      patchModel(model, { cooldownUntil: Date.now() + UNAVAILABLE_MS, reason: 'nicht verfügbar', failCount })
      continue
    }
    // 400 o. ä.: Modell kann die Anfrage nicht (z. B. Bild bei Text-Modell) → nächstes, ohne Cooldown
    patchModel(model, { failCount })
  }
  throw new AiExhaustedError(attempts)
}

// ---------- Embeddings ----------

export async function embed(text: string, parts?: Part[]): Promise<{ vector: number[]; model: string }> {
  const key = getApiKey()
  if (!key) throw new AiKeyError()
  const attempts: AttemptLog[] = []
  for (const model of EMBEDDING_CHAIN) {
    if (isOnCooldown(model)) {
      attempts.push({ model, status: 'skip' })
      continue
    }
    let res: Response
    try {
      res = await fetch(`${API_BASE}/models/${model}:embedContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          model: `models/${model}`,
          content: { parts: parts ?? [{ text }] },
          outputDimensionality: EMBEDDING_DIM,
        }),
      })
    } catch (e) {
      attempts.push({ model, status: 'netz', message: (e as Error).message })
      continue
    }
    if (res.ok) {
      const j = await res.json()
      const vector: number[] = j?.embedding?.values ?? j?.embeddings?.[0]?.values
      if (vector?.length) {
        patchModel(model, { lastOkAt: Date.now() })
        return { vector, model }
      }
      attempts.push({ model, status: 'parse' })
      continue
    }
    const msg = await readError(res)
    attempts.push({ model, status: res.status, message: msg })
    if (res.status === 401 || res.status === 403) throw new AiKeyError()
    const ms = res.status === 404 ? UNAVAILABLE_MS : COOLDOWN_MS
    patchModel(model, { cooldownUntil: Date.now() + ms, reason: `${res.status}` })
  }
  throw new AiExhaustedError(attempts)
}

// ---------- Key-Test ----------

/** Testet den Key mit einer Mini-Anfrage an das günstigste Modell. Gibt das antwortende Modell zurück. */
export async function testApiKey(key: string): Promise<{ ok: true; model: string } | { ok: false; message: string }> {
  const res = await fetch(`${API_BASE}/models?pageSize=1`, { headers: { 'x-goog-api-key': key } }).catch(() => null)
  if (!res) return { ok: false, message: 'Keine Verbindung. Bist du online?' }
  if (res.ok) return { ok: true, model: 'models.list' }
  if (res.status === 400 || res.status === 401 || res.status === 403)
    return { ok: false, message: 'Der Key wurde abgelehnt. Prüf, ob du ihn komplett kopiert hast.' }
  return { ok: false, message: `Google antwortet gerade mit ${res.status}. Später nochmal probieren.` }
}
