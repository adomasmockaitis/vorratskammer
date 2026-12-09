import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Barcode, CameraOff, Check, RotateCcw, Search } from 'lucide-react'
import { PANTRY_CATEGORY_LABELS } from '../../app/constants'
import { findFood } from '../../lib/nutrition'
import { lookupBarcode, type OffProduct } from '../../lib/openFoodFacts'
import { Button, Card, Field, Skeleton, inputClass, toast } from '../../ui/kit'
import type { ReviewScanItem } from './pantryService'

interface BarcodeDetectorInstance {
  detect(source: ImageBitmapSource): Promise<{ rawValue?: string }[]>
}

interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance
}

function getNativeBarcodeDetector(): BarcodeDetectorCtor | null {
  const w = window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }
  return typeof w.BarcodeDetector === 'function' ? w.BarcodeDetector : null
}

const BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128']

export function BarcodeScanner({
  onConfirm,
  onBack,
}: {
  onConfirm: (item: ReviewScanItem) => void
  onBack: () => void
}) {
  const readerId = useId().replace(/:/g, '_')
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [manualEan, setManualEan] = useState('')
  const [lookingUp, setLookingUp] = useState(false)
  const [product, setProduct] = useState<OffProduct | null>(null)
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [scanSession, setScanSession] = useState(0)

  const nativeSupported = typeof window !== 'undefined' && 'BarcodeDetector' in window
  const cameraActive = !product && !lookingUp && !notFoundCode && !cameraError

  function stopNativeStream() {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop()
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }

  async function handleCode(rawCode: string) {
    const code = rawCode.trim()
    if (!code) return
    stopNativeStream()
    setLookingUp(true)
    setNotFoundCode(null)
    setProduct(null)
    try {
      const hit = await lookupBarcode(code)
      if (!hit) {
        setNotFoundCode(code)
      } else {
        setProduct(hit)
      }
    } catch {
      toast('Produkt-Abfrage fehlgeschlagen. Prüfe deine Verbindung.', 'error')
      setNotFoundCode(code)
    } finally {
      setLookingUp(false)
    }
  }

  useEffect(() => {
    if (!cameraActive) return

    let cancelled = false
    let pollTimer: number | undefined
    let html5Scanner: { stop: () => Promise<void>; clear: () => void } | null = null

    const DetectorCtor = getNativeBarcodeDetector()

    if (DetectorCtor) {
      ;(async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' } },
            audio: false,
          })
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop())
            return
          }
          streamRef.current = stream
          if (videoRef.current) {
            videoRef.current.srcObject = stream
            await videoRef.current.play().catch(() => {})
          }
          const detector = new DetectorCtor({ formats: BARCODE_FORMATS })
          let busy = false
          pollTimer = window.setInterval(async () => {
            if (cancelled || busy || !videoRef.current || videoRef.current.readyState < 2) return
            busy = true
            try {
              const found = await detector.detect(videoRef.current)
              const code = found.find((f) => f.rawValue)?.rawValue
              if (code && !cancelled) {
                cancelled = true
                window.clearInterval(pollTimer)
                stopNativeStream()
                void handleCode(code)
              }
            } catch {
              // Frame überspringen
            } finally {
              busy = false
            }
          }, 250)
        } catch {
          if (!cancelled) {
            setCameraError('Kamera nicht verfügbar – gib die EAN einfach unten ein.')
          }
        }
      })()
    } else {
      ;(async () => {
        try {
          const mod = await import('html5-qrcode')
          if (cancelled) return
          const scanner = new mod.Html5Qrcode(readerId, {
            verbose: false,
            formatsToSupport: [
              mod.Html5QrcodeSupportedFormats.EAN_13,
              mod.Html5QrcodeSupportedFormats.EAN_8,
              mod.Html5QrcodeSupportedFormats.UPC_A,
              mod.Html5QrcodeSupportedFormats.UPC_E,
              mod.Html5QrcodeSupportedFormats.CODE_128,
            ],
          })
          html5Scanner = scanner
          await scanner.start(
            { facingMode: 'environment' },
            { fps: 10, qrbox: { width: 240, height: 140 } },
            (decodedText) => {
              if (cancelled) return
              cancelled = true
              void scanner
                .stop()
                .catch(() => {})
                .finally(() => {
                  try {
                    scanner.clear()
                  } catch {
                    // ignorieren
                  }
                })
              void handleCode(decodedText)
            },
            () => {},
          )
          if (cancelled) {
            await scanner.stop().catch(() => {})
            try {
              scanner.clear()
            } catch {
              // ignorieren
            }
          }
        } catch {
          if (!cancelled) {
            setCameraError('Kamera nicht verfügbar – gib die EAN einfach unten ein.')
          }
        }
      })()
    }

    return () => {
      cancelled = true
      if (pollTimer != null) window.clearInterval(pollTimer)
      stopNativeStream()
      if (html5Scanner) {
        const s = html5Scanner
        void s
          .stop()
          .catch(() => {})
          .finally(() => {
            try {
              s.clear()
            } catch {
              // ignorieren
            }
          })
      }
    }
  }, [cameraActive, readerId, scanSession])

  function handleManualSubmit(e: FormEvent) {
    e.preventDefault()
    if (!manualEan.trim()) return
    void handleCode(manualEan)
  }

  function handleResetScan() {
    setProduct(null)
    setNotFoundCode(null)
    setCameraError(null)
    setScanSession((s) => s + 1)
  }

  function handleConfirmProduct() {
    if (!product) return
    const displayName = product.brand && !product.name.toLowerCase().includes(product.brand.toLowerCase())
      ? `${product.name} (${product.brand})`
      : product.name

    onConfirm({
      name: displayName,
      category: product.category,
      keep: true,
      nutrition: product.nutrition,
      barcode: product.barcode,
      shelfLifeDays: findFood(product.name)?.shelfLifeDays,
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button type="button" onClick={onBack} className="tap inline-flex items-center gap-1.5 text-[14px] font-semibold text-ink-2">
          <ArrowLeft className="size-4" />
          Zurück
        </button>
        <span className="text-[12px] text-ink-3">EAN / Barcode</span>
      </div>

      {lookingUp && (
        <Card className="space-y-3 p-4">
          <p className="text-[14px] font-semibold text-ink-2">Suche Produkt …</p>
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-14 w-full" />
        </Card>
      )}

      {!lookingUp && product && (
        <Card className="space-y-3 p-4">
          <div>
            <p className="text-[12px] font-semibold text-sage">Gefunden · {PANTRY_CATEGORY_LABELS[product.category]}</p>
            <h4 className="mt-0.5 text-[18px] font-bold text-ink">{product.name}</h4>
            {(product.brand || product.quantity) && (
              <p className="text-[13px] text-ink-2">
                {[product.brand, product.quantity].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>

          {product.nutrition ? (
            <div className="rounded-2xl bg-card-2 p-3">
              <p className="mb-1.5 text-[12px] font-semibold text-ink-3">Nährwerte pro 100 g</p>
              <div className="num grid grid-cols-4 gap-2 text-center text-[13px]">
                <div>
                  <p className="font-bold text-ink">{Math.round(product.nutrition.kcal)}</p>
                  <p className="text-[11px] text-ink-3">kcal</p>
                </div>
                <div>
                  <p className="font-bold text-sage">{product.nutrition.protein.toFixed(1)} g</p>
                  <p className="text-[11px] text-ink-3">Protein</p>
                </div>
                <div>
                  <p className="font-bold text-amber">{product.nutrition.carbs.toFixed(1)} g</p>
                  <p className="text-[11px] text-ink-3">Carbs</p>
                </div>
                <div>
                  <p className="font-bold text-berry">{product.nutrition.fat.toFixed(1)} g</p>
                  <p className="text-[11px] text-ink-3">Fett</p>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-[12px] text-ink-3">Keine Nährwertdaten hinterlegt.</p>
          )}

          <div className="flex gap-2 pt-1">
            <Button type="button" variant="soft" onClick={handleResetScan} icon={<RotateCcw className="size-4" />}>
              Neu
            </Button>
            <Button type="button" variant="primary" className="flex-1" onClick={handleConfirmProduct} icon={<Check className="size-4" />}>
              In die Prüfung
            </Button>
          </div>
        </Card>
      )}

      {!lookingUp && notFoundCode && (
        <Card className="space-y-3 p-4">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-card-2 text-ink-3">
              <Barcode className="size-5" />
            </div>
            <div>
              <p className="text-[15px] font-bold text-ink">Kein Produkt gefunden</p>
              <p className="num text-[13px] text-ink-3">Code {notFoundCode} ist bei OpenFoodFacts nicht bekannt.</p>
            </div>
          </div>
          <Button type="button" variant="soft" size="sm" onClick={handleResetScan} icon={<RotateCcw className="size-4" />}>
            Nochmal scannen
          </Button>
        </Card>
      )}

      {!lookingUp && !product && !notFoundCode && (
        <>
          {cameraError ? (
            <Card className="flex items-center gap-3 bg-card-2 p-4">
              <CameraOff className="size-5 shrink-0 text-ink-3" />
              <p className="text-[13px] text-ink-2">{cameraError}</p>
            </Card>
          ) : (
            <div className="relative overflow-hidden rounded-card border border-line bg-black">
              {nativeSupported ? (
                <video ref={videoRef} playsInline muted autoPlay className="aspect-[4/3] w-full object-cover" />
              ) : (
                <div id={readerId} className="min-h-[220px] w-full" />
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-2 text-center">
                <span className="rounded-full bg-black/60 px-3 py-1 text-[12px] font-medium text-white">
                  Barcode in die Mitte halten
                </span>
              </div>
            </div>
          )}
        </>
      )}

      <form onSubmit={handleManualSubmit} className="space-y-2">
        <Field label="Oder EAN manuell eingeben">
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              value={manualEan}
              onChange={(e) => setManualEan(e.target.value)}
              placeholder="z. B. 4008400402222"
              className={inputClass}
            />
            <Button type="submit" variant="soft" className="px-4" disabled={!manualEan.trim() || lookingUp}>
              <Search className="size-4" />
              Suchen
            </Button>
          </div>
        </Field>
      </form>
    </div>
  )
}
