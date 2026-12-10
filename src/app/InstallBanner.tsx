import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'
import { useLocation } from 'react-router-dom'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const KEY = 'vk.installDismissed'

/** Dezenter Hinweis "Als App installieren" (Android/Chrome; iOS zeigt eine Anleitung). */
export function InstallBanner() {
  const { pathname } = useLocation()
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null)
  const [hidden, setHidden] = useState(() => {
    const t = Number(localStorage.getItem(KEY) || 0)
    return Date.now() - t < 14 * 86_400_000
  })
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)

  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault()
      setEvt(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', on)
    return () => window.removeEventListener('beforeinstallprompt', on)
  }, [])

  if (standalone || hidden || pathname !== '/' || (!evt && !ios)) return null

  const dismiss = () => {
    localStorage.setItem(KEY, String(Date.now()))
    setHidden(true)
  }

  return (
    <div className="animate-rise fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-30 mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-line bg-card p-3 shadow-float">
      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-terra-soft text-terra">
        <Download className="size-5" />
      </div>
      <p className="flex-1 text-[13px] text-ink-2">
        {evt ? 'Als App installieren – startet schneller und läuft offline.' : 'Tipp: Teilen → „Zum Home-Bildschirm“ – dann läuft’s wie eine App.'}
      </p>
      {evt && (
        <button
          className="tap h-9 rounded-full bg-terra px-3.5 text-[13px] font-semibold text-white"
          onClick={async () => {
            await evt.prompt()
            await evt.userChoice
            setEvt(null)
            dismiss()
          }}
        >
          Installieren
        </button>
      )}
      <button aria-label="Ausblenden" onClick={dismiss} className="tap grid size-8 place-items-center rounded-full text-ink-3">
        <X className="size-4" />
      </button>
    </div>
  )
}
