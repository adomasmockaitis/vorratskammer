import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { dismissDealImport, useDealImportJob } from '../features/pantry/dealImportJob'
import { cx } from '../ui/kit'

function formatDoneSummary(result: {
  savedCount: number
  store?: string
  uncertainCount: number
  failedPages: number
}): string {
  const parts: string[] = []
  if (result.savedCount === 0) {
    parts.push('Keine kochbaren Angebote gefunden')
  } else {
    const base = result.savedCount === 1 ? '1 Angebot' : `${result.savedCount} Angebote`
    parts.push(result.store ? `${base} von ${result.store}` : base)
    if (result.uncertainCount > 0) parts.push(`${result.uncertainCount} bitte prüfen`)
  }
  if (result.failedPages > 0) {
    parts.push(result.failedPages === 1 ? '1 Seite nicht lesbar' : `${result.failedPages} Seiten nicht lesbar`)
  }
  return parts.join(' · ')
}

export function DealImportNotice() {
  const job = useDealImportJob()
  const location = useLocation()
  const navigate = useNavigate()

  if (job.status === 'idle') return null

  const hideNav = location.pathname.startsWith('/kochen/modus') || location.pathname.startsWith('/swipe')
  const hasRecipeBar = location.pathname.startsWith('/kochen/rezept/')
  const bottomClass = hideNav
    ? 'bottom-[max(env(safe-area-inset-bottom),16px)]'
    : hasRecipeBar
      ? 'bottom-[calc(env(safe-area-inset-bottom)+128px)]'
      : 'bottom-[calc(env(safe-area-inset-bottom)+76px)]'

  if (job.status === 'running') {
    const { page, total, text } = job.progress
    const pct = page != null && total != null && total > 0 ? Math.min(100, Math.round(((page - 1) / total) * 100)) : null

    return (
      <div className={cx('animate-rise pointer-events-none fixed inset-x-3 z-[35] mx-auto max-w-xl', bottomClass)}>
        <div className="pointer-events-auto rounded-2xl border border-line bg-card/95 px-3.5 py-2.5 shadow-float backdrop-blur">
          <div className="flex items-center gap-2.5">
            <div className="grid size-8 shrink-0 place-items-center rounded-xl bg-sage-soft text-sage">
              <Loader2 className="size-4 animate-spin" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-bold text-ink">Prospekt wird gelesen</p>
              <p className="truncate text-[12px] text-ink-3">{text}</p>
            </div>
            {pct != null && <span className="num text-[12px] font-semibold text-sage">{pct} %</span>}
          </div>
          {pct != null && (
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-card-2">
              <div className="h-full rounded-full bg-sage transition-[width] duration-300" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
      </div>
    )
  }

  if (job.status === 'done') {
    const isOnDealsTab =
      location.pathname === '/vorrat' && new URLSearchParams(location.search).get('tab') === 'angebote'
    const summary = formatDoneSummary(job.result)

    return (
      <div className={cx('animate-rise fixed inset-x-3 z-[35] mx-auto max-w-xl', bottomClass)}>
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            if (!isOnDealsTab) navigate('/vorrat?tab=angebote')
            dismissDealImport()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              if (!isOnDealsTab) navigate('/vorrat?tab=angebote')
              dismissDealImport()
            }
          }}
          className="tap flex cursor-pointer items-center gap-3 rounded-2xl border border-sage/30 bg-card p-3 shadow-float"
        >
          <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-sage-soft text-sage">
            <CheckCircle2 className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-bold text-ink">Prospekt fertig analysiert</p>
            <p className="truncate text-[12px] text-ink-2">{summary}</p>
          </div>
          <button
            type="button"
            aria-label="Meldung schließen"
            onClick={(e) => {
              e.stopPropagation()
              dismissDealImport()
            }}
            className="tap grid size-8 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-card-2 hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className={cx('animate-rise fixed inset-x-3 z-[35] mx-auto max-w-xl', bottomClass)}>
      <div className="flex items-center gap-3 rounded-2xl border border-berry/30 bg-card p-3 shadow-float">
        <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-berry/10 text-berry">
          <AlertCircle className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-bold text-berry">Prospekt konnte nicht gelesen werden</p>
          <p className="line-clamp-2 text-[12px] text-ink-2">{job.message}</p>
        </div>
        <button
          type="button"
          aria-label="Meldung schließen"
          onClick={() => dismissDealImport()}
          className="tap grid size-8 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-card-2 hover:text-ink"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  )
}
