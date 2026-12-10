import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Sparkles, X } from 'lucide-react'
import { SWIPE_DECK } from '../../ml/swipeDeck'
import { Button, Card, IconButton } from '../../ui/kit'
import { SwipeDeck } from './SwipeDeck'

export default function SwipePage() {
  const navigate = useNavigate()
  const [progress, setProgress] = useState({ current: 1, total: SWIPE_DECK.length })
  const [doneLikes, setDoneLikes] = useState<number | null>(null)

  const handleProgress = useCallback((current: number, total: number) => {
    setProgress({ current, total })
  }, [])

  const handleClose = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate('/')
  }

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 pt-safe pb-safe">
        {doneLikes === null ? (
          <>
            <header className="flex items-center justify-between gap-3 pt-4 pb-2">
              <IconButton label="Schließen" onClick={handleClose}>
                <X className="size-5" />
              </IconButton>

              <span className="num text-[14px] font-bold text-ink-2">
                {progress.current} / {progress.total}
              </span>

              <Button type="button" variant="ghost" size="sm" onClick={() => navigate('/kochen')}>
                Überspringen
              </Button>
            </header>

            <main className="flex flex-1 flex-col justify-center py-4">
              <SwipeDeck onDone={setDoneLikes} onProgress={handleProgress} />
            </main>
          </>
        ) : (
          <main className="flex flex-1 flex-col justify-center py-8">
            <Card className="animate-rise space-y-5 p-6 text-center">
              <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage-soft text-sage">
                <Sparkles className="size-7" />
              </div>

              <div>
                <h1 className="text-[24px] leading-tight font-bold">Dein Startprofil steht</h1>
                <p className="mt-2 text-[15px] text-ink-2">
                  Du hast <span className="num font-bold text-ink">{doneLikes}</span>{' '}
                  {doneLikes === 1 ? 'Gericht' : 'Gerichte'} gemocht. Daraus lernt die App direkt deinen Geschmack.
                </p>
              </div>

              <Button
                type="button"
                size="lg"
                className="w-full"
                onClick={() => navigate('/kochen')}
              >
                Zu den Rezepten
                <ArrowRight className="size-5" />
              </Button>
            </Card>
          </main>
        )}
      </div>
    </div>
  )
}
