import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { ArrowLeft, Barcode, Camera, FileText, Mic, MicOff, ReceiptText, Upload } from 'lucide-react'
import { parsePantryText, parseReceiptText, scanImages, type ScanKind } from '../../ai/tasks'
import { speechSupported, startDictation } from '../../lib/speech'
import type { PantryItem, Receipt } from '../../types'
import { Button, Card, Sheet, Skeleton, aiErrorText, cx, toast } from '../../ui/kit'
import { BarcodeScanner } from './BarcodeScanner'
import { ScanReview } from './ScanReview'
import type { ReviewScanItem } from './pantryService'

type Mode = 'home' | 'loading' | 'barcode' | 'dictate' | 'review'

interface ReviewData {
  items: ReviewScanItem[]
  store?: string
  total?: number
  source: PantryItem['source']
  receiptSource?: Receipt['source']
}

export function Scanner({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('home')
  const [loadingText, setLoadingText] = useState('Lese deinen Bon …')
  const [review, setReview] = useState<ReviewData | null>(null)
  const [dragging, setDragging] = useState(false)
  const [droppedImages, setDroppedImages] = useState<File[] | null>(null)

  const [transcript, setTranscript] = useState('')
  const [listening, setListening] = useState(false)

  const stopDictationRef = useRef<(() => void) | null>(null)
  const fridgeInputRef = useRef<HTMLInputElement | null>(null)
  const receiptInputRef = useRef<HTMLInputElement | null>(null)
  const pdfInputRef = useRef<HTMLInputElement | null>(null)

  const canSpeak = speechSupported()

  function stopListeningOnly() {
    if (stopDictationRef.current) {
      stopDictationRef.current()
      stopDictationRef.current = null
    }
    setListening(false)
  }

  function resetAll() {
    stopListeningOnly()
    setMode('home')
    setReview(null)
    setDroppedImages(null)
    setDragging(false)
    setTranscript('')
  }

  useEffect(() => {
    if (!open) resetAll()
  }, [open])

  useEffect(() => {
    return () => {
      if (stopDictationRef.current) {
        stopDictationRef.current()
        stopDictationRef.current = null
      }
    }
  }, [])

  function handleClose() {
    resetAll()
    onClose()
  }

  async function runImageScan(files: Blob[], kind: ScanKind) {
    if (!files.length) return
    setDroppedImages(null)
    setLoadingText(kind === 'kuehlschrank' ? 'Schaue ins Foto …' : 'Lese deinen Bon …')
    setMode('loading')
    try {
      const res = await scanImages(files, kind)
      if (!res.items.length) {
        toast('Nichts erkannt – versuch es nochmal mit besserem Licht.', 'info')
        setMode('home')
        return
      }
      setReview({
        items: res.items,
        store: res.store,
        total: res.total,
        source: kind === 'kuehlschrank' ? 'foto' : 'bon',
        receiptSource: kind === 'kuehlschrank' ? 'kuehlschrank' : 'foto',
      })
      setMode('review')
    } catch (e) {
      toast(aiErrorText(e), 'error')
      setMode('home')
    }
  }

  async function runPdfScan(file: File) {
    setDroppedImages(null)
    setLoadingText('Lese deine PDF …')
    setMode('loading')
    try {
      const { extractPdfText, renderPdfPages } = await import('../../lib/pdf')
      const text = await extractPdfText(file)
      const res =
        text.trim().length > 40
          ? await parseReceiptText(text)
          : await (async () => {
              setLoadingText('Rendere Seiten und lese Bon …')
              const pages = await renderPdfPages(file, 3)
              return scanImages(pages, 'bon')
            })()
      if (!res.items.length) {
        toast('Auf der PDF wurde nichts zum Kochen erkannt.', 'info')
        setMode('home')
        return
      }
      setReview({
        items: res.items,
        store: res.store,
        total: res.total,
        source: 'ebon',
        receiptSource: 'ebon',
      })
      setMode('review')
    } catch (e) {
      toast(aiErrorText(e), 'error')
      setMode('home')
    }
  }

  async function runTextParse(raw: string) {
    const clean = raw.trim()
    if (!clean) {
      toast('Sag oder schreib erst ein paar Zutaten.', 'info')
      return
    }
    setLoadingText('Sortiere deine Liste …')
    setMode('loading')
    try {
      const res = await parsePantryText(clean)
      if (!res.items.length) {
        toast('Konnte daraus nichts erkennen.', 'info')
        setMode('dictate')
        return
      }
      setReview({
        items: res.items,
        source: 'diktat',
      })
      setMode('review')
    } catch (e) {
      toast(aiErrorText(e), 'error')
      setMode('dictate')
    }
  }

  function handleFileInput(e: ChangeEvent<HTMLInputElement>, handler: (files: File[]) => void) {
    const list = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (list.length) handler(list)
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragging(false)
    const files = Array.from(e.dataTransfer.files ?? [])
    if (!files.length) return

    const pdf = files.find((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'))
    if (pdf) {
      void runPdfScan(pdf)
      return
    }

    const images = files.filter((f) => f.type.startsWith('image/'))
    if (images.length) {
      setDroppedImages(images)
      return
    }

    toast('Bitte Bild- oder PDF-Dateien ablegen.', 'info')
  }

  function toggleDictation() {
    if (listening) {
      stopListeningOnly()
      if (transcript.trim()) {
        void runTextParse(transcript)
      }
      return
    }

    const latestRef = { text: transcript }
    setListening(true)
    const stop = startDictation(
      (text) => {
        latestRef.text = text
        setTranscript(text)
      },
      () => {
        stopDictationRef.current = null
        setListening(false)
      },
      (err) => {
        toast(`Diktat-Fehler: ${err}`, 'error')
        stopDictationRef.current = null
        setListening(false)
      },
    )
    stopDictationRef.current = stop
  }

  const titleByMode: Record<Mode, string> = {
    home: 'Was hast du da?',
    loading: 'Einen Moment …',
    barcode: 'Barcode scannen',
    dictate: canSpeak ? 'Einfach diktieren' : 'Liste eintippen',
    review: 'Kurz prüfen',
  }

  return (
    <Sheet open={open} onClose={handleClose} title={titleByMode[mode]}>
      <input
        ref={fridgeInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        className="hidden"
        onChange={(e) => handleFileInput(e, (files) => void runImageScan(files, 'kuehlschrank'))}
      />
      <input
        ref={receiptInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        className="hidden"
        onChange={(e) => handleFileInput(e, (files) => void runImageScan(files, 'bon'))}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => handleFileInput(e, (files) => void runPdfScan(files[0]))}
      />

      {mode === 'home' && (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className="space-y-4"
        >
          <div
            className={cx(
              'rounded-card border-2 border-dashed p-4 text-center transition-colors',
              dragging ? 'border-terra bg-terra-soft' : 'border-line bg-card-2/60',
            )}
          >
            <Upload className="mx-auto mb-1.5 size-5 text-ink-3" />
            <p className="text-[13px] font-semibold text-ink-2">Fotos oder eBon-PDF hier ablegen</p>
            <p className="text-[12px] text-ink-3">Oder unten direkt eine Methode wählen</p>

            {droppedImages && (
              <div className="mt-3 flex flex-wrap justify-center gap-2 border-t border-line pt-3">
                <Button size="sm" variant="primary" onClick={() => void runImageScan(droppedImages, 'bon')}>
                  Als Kassenbon lesen
                </Button>
                <Button size="sm" variant="sage" onClick={() => void runImageScan(droppedImages, 'kuehlschrank')}>
                  Als Kühlschrank-Foto
                </Button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => fridgeInputRef.current?.click()}
              className="tap flex flex-col items-start gap-2 rounded-card border border-line bg-card p-4 text-left shadow-card"
            >
              <span className="grid size-11 place-items-center rounded-2xl bg-sage-soft text-sage">
                <Camera className="size-5" />
              </span>
              <div>
                <p className="text-[15px] font-bold text-ink">Kühlschrank-Foto</p>
                <p className="text-[12px] text-ink-3">Regal oder Einkauf knipsen</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => receiptInputRef.current?.click()}
              className="tap flex flex-col items-start gap-2 rounded-card border border-line bg-card p-4 text-left shadow-card"
            >
              <span className="grid size-11 place-items-center rounded-2xl bg-terra-soft text-terra">
                <ReceiptText className="size-5" />
              </span>
              <div>
                <p className="text-[15px] font-bold text-ink">Kassenbon-Foto</p>
                <p className="text-[12px] text-ink-3">Papierbon abfotografieren</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              className="tap flex flex-col items-start gap-2 rounded-card border border-line bg-card p-4 text-left shadow-card"
            >
              <span className="grid size-11 place-items-center rounded-2xl bg-amber-soft text-amber">
                <FileText className="size-5" />
              </span>
              <div>
                <p className="text-[15px] font-bold text-ink">eBon-PDF</p>
                <p className="text-[12px] text-ink-3">Digitalen Bon hochladen</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode('barcode')}
              className="tap flex flex-col items-start gap-2 rounded-card border border-line bg-card p-4 text-left shadow-card"
            >
              <span className="grid size-11 place-items-center rounded-2xl bg-card-2 text-ink">
                <Barcode className="size-5" />
              </span>
              <div>
                <p className="text-[15px] font-bold text-ink">Barcode</p>
                <p className="text-[12px] text-ink-3">EAN scannen oder tippen</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode('dictate')}
              className="tap col-span-2 flex items-center gap-3.5 rounded-card border border-line bg-card p-4 text-left shadow-card"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-terra-soft text-terra">
                <Mic className="size-5" />
              </span>
              <div>
                <p className="text-[15px] font-bold text-ink">Diktieren</p>
                <p className="text-[12px] text-ink-3">Einfach aufzählen oder als Text einfügen</p>
              </div>
            </button>
          </div>
        </div>
      )}

      {mode === 'loading' && (
        <div className="space-y-3 py-2">
          <p className="text-[15px] font-semibold text-ink-2">{loadingText}</p>
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      )}

      {mode === 'barcode' && (
        <BarcodeScanner
          onBack={() => setMode('home')}
          onConfirm={(item) => {
            setReview({ items: [item], source: 'barcode' })
            setMode('review')
          }}
        />
      )}

      {mode === 'dictate' && (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => {
              stopListeningOnly()
              setMode('home')
            }}
            className="tap inline-flex items-center gap-1.5 text-[14px] font-semibold text-ink-2"
          >
            <ArrowLeft className="size-4" />
            Zurück
          </button>

          {canSpeak && (
            <div className="flex flex-col items-center py-3">
              <div className="relative">
                {listening && (
                  <span className="absolute -inset-3 animate-ping rounded-full bg-terra/25" aria-hidden />
                )}
                <button
                  type="button"
                  onClick={toggleDictation}
                  aria-label={listening ? 'Diktat stoppen' : 'Diktat starten'}
                  className={cx(
                    'tap relative grid size-20 place-items-center rounded-full text-white shadow-float transition-colors',
                    listening ? 'bg-berry' : 'bg-terra',
                  )}
                >
                  {listening ? <MicOff className="size-8" /> : <Mic className="size-8" />}
                </button>
              </div>
              <p className="mt-3 text-[13px] font-medium text-ink-2">
                {listening ? 'Höre zu … tippe zum Auswerten' : 'Tippe aufs Mikrofon und zähle auf'}
              </p>
            </div>
          )}

          <Card className="p-3">
            <textarea
              rows={4}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="z. B. zwei Paprika, ein Kilo Kartoffeln, Feta, Hafermilch …"
              className="w-full resize-none bg-transparent text-[15px] text-ink placeholder:text-ink-3 outline-none"
            />
          </Card>

          <Button
            type="button"
            variant="primary"
            className="w-full"
            disabled={!transcript.trim() || listening}
            onClick={() => void runTextParse(transcript)}
          >
            Liste auswerten
          </Button>
        </div>
      )}

      {mode === 'review' && review && (
        <ScanReview
          items={review.items}
          store={review.store}
          total={review.total}
          source={review.source}
          receiptSource={review.receiptSource}
          onBack={() => setMode('home')}
          onSaved={() => handleClose()}
        />
      )}
    </Sheet>
  )
}
