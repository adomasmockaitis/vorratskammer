/** Web Speech API (Diktieren, 0 Tokens) + MediaRecorder (Audio für Gemini). */

type SR = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}

function getSR(): (new () => SR) | null {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const speechSupported = () => !!getSR()

/** Startet Diktat. onText bekommt den bisherigen Gesamttext; Rückgabe = stop(). */
export function startDictation(onText: (text: string, final: boolean) => void, onEnd: () => void, onError?: (e: string) => void) {
  const Ctor = getSR()
  if (!Ctor) {
    onError?.('Diktieren wird von diesem Browser nicht unterstützt.')
    onEnd()
    return () => {}
  }
  const rec = new Ctor()
  rec.lang = 'de-DE'
  rec.interimResults = true
  rec.continuous = true
  rec.onresult = (e) => {
    let text = ''
    let final = true
    for (let i = 0; i < e.results.length; i++) {
      text += e.results[i][0].transcript
      if (!e.results[i].isFinal) final = false
    }
    onText(text.trim(), final)
  }
  rec.onerror = (e) => onError?.(e.error)
  rec.onend = onEnd
  rec.start()
  return () => rec.stop()
}

export const recorderSupported = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

/** Nimmt Audio auf. Rückgabe: stop() → Promise<Blob>. */
export async function startRecording(maxMs = 60_000): Promise<{ stop: () => Promise<Blob> }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported(m))
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  const done = new Promise<Blob>((resolve) => {
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop())
      resolve(new Blob(chunks, { type: (rec.mimeType || 'audio/webm').split(';')[0] }))
    }
  })
  rec.start()
  const timer = setTimeout(() => rec.state !== 'inactive' && rec.stop(), maxMs)
  return {
    stop: () => {
      clearTimeout(timer)
      if (rec.state !== 'inactive') rec.stop()
      return done
    },
  }
}
