import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { Clock } from 'lucide-react'
import { db } from '../../db/db'
import { daysUntil, relativeDays } from '../../lib/dates'
import { Button, Card, cx } from '../../ui/kit'

export function ExpiryRadar() {
  const navigate = useNavigate()

  const expiring = useLiveQuery(async () => {
    const all = await db.pantry.toArray()
    return all
      .filter((item): item is typeof item & { expiresAt: number } => item.expiresAt != null && daysUntil(item.expiresAt) <= 3)
      .sort((a, b) => a.expiresAt - b.expiresAt)
  }, [])

  if (!expiring || expiring.length === 0) return null

  const visible = expiring.slice(0, 6)
  const extraCount = expiring.length - visible.length

  return (
    <Card className="border-amber/30 bg-amber-soft/50 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="size-4 text-amber" />
          <h3 className="text-[15px] font-bold text-ink">Bald fällig</h3>
        </div>
        <span className="num rounded-full bg-amber/15 px-2 py-0.5 text-[12px] font-bold text-amber">
          {expiring.length}
        </span>
      </div>

      <ul className="mt-2.5 space-y-1.5">
        {visible.map((item) => {
          const days = daysUntil(item.expiresAt)
          return (
            <li
              key={item.id ?? item.name}
              className="flex items-center justify-between gap-3 text-[13px]"
            >
              <span className="truncate font-medium text-ink">{item.name}</span>
              <span
                className={cx(
                  'num shrink-0 font-semibold',
                  days <= 0 ? 'text-berry' : 'text-amber',
                )}
              >
                {relativeDays(item.expiresAt)}
              </span>
            </li>
          )
        })}
        {extraCount > 0 && (
          <li className="num text-[12px] text-ink-3">+ {extraCount} weitere</li>
        )}
      </ul>

      <Button
        variant="primary"
        size="sm"
        className="mt-3.5 w-full"
        onClick={() => navigate('/kochen?modus=vorrat')}
      >
        Daraus was kochen
      </Button>
    </Card>
  )
}
