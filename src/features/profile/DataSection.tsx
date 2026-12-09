import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { AlertTriangle, Download, HardDrive, ShieldCheck, Upload } from 'lucide-react'
import { downloadBackup, importBackup } from '../../lib/backup'
import { Button, Card, Sheet, aiErrorText, toast } from '../../ui/kit'

function formatMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',')
}

export function DataSection({ lastBackupAt }: { lastBackupAt?: number }) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [downloading, setDownloading] = useState(false)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [importing, setImporting] = useState(false)
  const [usageMb, setUsageMb] = useState<string | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [persisting, setPersisting] = useState(false)

  useEffect(() => {
    let active = true
    const loadStorage = async () => {
      try {
        if (navigator.storage?.estimate) {
          const est = await navigator.storage.estimate()
          if (active && est.usage != null) {
            setUsageMb(formatMb(est.usage))
          }
        }
        if (navigator.storage?.persisted) {
          const isPersisted = await navigator.storage.persisted()
          if (active) setPersisted(isPersisted)
        }
      } catch {
        // Speicher-Info optional
      }
    }
    void loadStorage()
    return () => {
      active = false
    }
  }, [])

  const handleDownload = async () => {
    setDownloading(true)
    try {
      await downloadBackup()
      toast('Backup heruntergeladen')
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setDownloading(false)
    }
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setPendingFile(file)
    }
    e.target.value = ''
  }

  const handleConfirmImport = async () => {
    if (!pendingFile) return
    setImporting(true)
    try {
      const { rows } = await importBackup(pendingFile)
      setPendingFile(null)
      toast(`${rows} Einträge wiederhergestellt`)
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setImporting(false)
    }
  }

  const handlePersistStorage = async () => {
    if (!navigator.storage?.persist) {
      toast('Wird von diesem Browser nicht unterstützt', 'info')
      return
    }
    setPersisting(true)
    try {
      const granted = await navigator.storage.persist()
      setPersisted(granted)
      if (granted) {
        toast('Speicher dauerhaft gesichert')
      } else {
        toast('Browser hat dauerhaften Speicher abgelehnt', 'info')
      }
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setPersisting(false)
    }
  }

  const daysAgo = lastBackupAt != null ? Math.max(0, Math.floor((Date.now() - lastBackupAt) / 86_400_000)) : null

  return (
    <>
      <Card className="space-y-4 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[15px] font-bold">Lokale Sicherung</p>
            <p className="mt-0.5 text-[13px] text-ink-3">
              {daysAgo === null ? (
                'Letztes Backup: noch keins'
              ) : daysAgo === 0 ? (
                'Letztes Backup: heute'
              ) : daysAgo === 1 ? (
                'Letztes Backup: vor 1 Tag'
              ) : (
                <>
                  Letztes Backup: vor <span className="num">{daysAgo}</span> Tagen
                </>
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Button
            type="button"
            variant="sage"
            size="md"
            loading={downloading}
            icon={<Download className="size-4" />}
            onClick={() => void handleDownload()}
          >
            Backup herunterladen
          </Button>
          <Button
            type="button"
            variant="outline"
            size="md"
            icon={<Upload className="size-4" />}
            onClick={() => fileInputRef.current?.click()}
          >
            Backup wiederherstellen
          </Button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <div className="flex items-center gap-2.5 text-[13px] text-ink-2">
            <HardDrive className="size-4 text-ink-3" />
            <span>
              Speicher:{' '}
              <span className="num font-semibold text-ink">{usageMb !== null ? `${usageMb} MB` : 'unbekannt'}</span>
            </span>
            {persisted && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sage-soft px-2 py-0.5 text-[11px] font-semibold text-sage">
                <ShieldCheck className="size-3" />
                gesichert
              </span>
            )}
          </div>

          <Button
            type="button"
            variant="soft"
            size="sm"
            loading={persisting}
            onClick={() => void handlePersistStorage()}
          >
            Speicher dauerhaft sichern
          </Button>
        </div>
      </Card>

      <Sheet
        open={!!pendingFile}
        onClose={() => setPendingFile(null)}
        title="Backup wiederherstellen"
        footer={
          <div className="flex gap-2.5">
            <Button type="button" variant="ghost" className="flex-1" onClick={() => setPendingFile(null)}>
              Abbrechen
            </Button>
            <Button
              type="button"
              variant="danger"
              className="flex-1"
              loading={importing}
              onClick={() => void handleConfirmImport()}
            >
              Daten ersetzen
            </Button>
          </div>
        }
      >
        <div className="space-y-3 pt-2">
          <div className="flex items-start gap-2.5 rounded-2xl bg-berry/10 px-3.5 py-3 text-[13px] font-medium text-berry">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <p>Achtung: Das Wiederherstellen ersetzt alle aktuellen lokalen Daten auf diesem Gerät.</p>
          </div>
          {pendingFile && (
            <div className="rounded-2xl border border-line bg-card-2 px-3.5 py-2.5 text-[13px] text-ink-2">
              Datei: <span className="font-semibold text-ink">{pendingFile.name}</span>
            </div>
          )}
        </div>
      </Sheet>
    </>
  )
}
