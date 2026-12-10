import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { FileText, Upload } from 'lucide-react'
import { Button, Sheet, Skeleton, aiErrorText, cx, toast } from '../../ui/kit'
import { importDealsFromFiles } from './dealService'

export function DealImportSheet({
  open,
  onClose,
  onImported,
}: {
  open: boolean
  onClose: () => void
  onImported: (dishesByDealId: Record<number, string[]>) => void
}) {
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [statusText, setStatusText] = useState('Schnüffle durch den Prospekt …')
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    if (!open) {
      setDragging(false)
      setStatusText('Schnüffle durch den Prospekt …')
    }
  }, [open])

  async function processFiles(files: File[]) {
    const validFiles = files.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf') || f.type.startsWith('image/'),
    )
    if (!validFiles.length) {
      toast('Bitte PDF-Prospekt oder Bilder auswählen.', 'info')
      return
    }

    setLoading(true)
    setStatusText('Schnüffle durch den Prospekt …')
    try {
      const res = await importDealsFromFiles(validFiles, (msg) => {
        if (mountedRef.current) setStatusText(msg)
      })
      if (!mountedRef.current) return

      if (res.savedCount === 0) {
        toast('Keine kochbaren Angebote im Prospekt gefunden.', 'info')
        return
      }

      onImported(res.dishesByDealId)
      const label = res.savedCount === 1 ? '1 Angebot gespeichert' : `${res.savedCount} Angebote gespeichert`
      toast(res.topCount > 0 ? `${label} (${res.topCount} Top-Deals)` : label)
      onClose()
    } catch (e) {
      if (mountedRef.current) {
        toast(aiErrorText(e), 'error')
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false)
      }
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length) void processFiles(files)
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragging(false)
    if (loading) return
    const files = Array.from(e.dataTransfer.files ?? [])
    if (files.length) void processFiles(files)
  }

  function handleClose() {
    if (loading) return
    onClose()
  }

  return (
    <Sheet open={open} onClose={handleClose} title={loading ? 'Einen Moment …' : 'Prospekt hinzufügen'}>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,image/*"
        multiple
        className="hidden"
        onChange={handleFileChange}
      />

      {loading ? (
        <div className="space-y-3 py-2">
          <p className="text-[15px] font-semibold text-ink-2">{statusText}</p>
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : (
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
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                fileInputRef.current?.click()
              }
            }}
            className={cx(
              'tap cursor-pointer rounded-card border-2 border-dashed p-6 text-center transition-colors',
              dragging ? 'border-sage bg-sage-soft' : 'border-line bg-card-2/60',
            )}
          >
            <div className="mx-auto mb-2.5 grid size-12 place-items-center rounded-2xl bg-sage-soft text-sage">
              <FileText className="size-6" />
            </div>
            <p className="text-[15px] font-bold text-ink">Prospekt-PDF oder Screenshots hier ablegen</p>
            <p className="mt-1 text-[13px] text-ink-3">PDF (bis 6 Seiten) oder mehrere Bilder auf einmal</p>
          </div>

          <Button
            type="button"
            variant="sage"
            icon={<Upload className="size-4" />}
            onClick={() => fileInputRef.current?.click()}
            className="w-full"
          >
            Dateien auswählen
          </Button>
        </div>
      )}
    </Sheet>
  )
}
