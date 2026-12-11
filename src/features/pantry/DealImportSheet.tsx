import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { FileText, Upload } from 'lucide-react'
import { Button, Sheet, cx, toast } from '../../ui/kit'
import { isDealImportRunning, startDealImport } from './dealImportJob'

export function DealImportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [dragging, setDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!open) setDragging(false)
  }, [open])

  function processFiles(files: File[]) {
    const validFiles = files.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf') || f.type.startsWith('image/'),
    )
    if (!validFiles.length) {
      toast('Bitte PDF-Prospekt oder Bilder auswählen.', 'info')
      return
    }
    if (isDealImportRunning()) {
      toast('Ein Prospekt wird gerade schon gelesen – kurz warten', 'info')
      return
    }
    const started = startDealImport(validFiles)
    if (!started) {
      toast('Ein Prospekt wird gerade schon gelesen – kurz warten', 'info')
      return
    }
    onClose()
    toast('Läuft im Hintergrund – du kannst weiter rumklicken', 'info')
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length) processFiles(files)
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragging(false)
    const files = Array.from(e.dataTransfer.files ?? [])
    if (files.length) processFiles(files)
  }

  return (
    <Sheet open={open} onClose={onClose} title="Prospekt hinzufügen">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,image/*"
        multiple
        className="hidden"
        onChange={handleFileChange}
      />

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
          <p className="mt-1 text-[13px] text-ink-3">Ganzer PDF-Prospekt oder mehrere Screenshots – läuft im Hintergrund</p>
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
    </Sheet>
  )
}
