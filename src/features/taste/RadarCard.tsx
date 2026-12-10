import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { Radar } from 'lucide-react'
import { computeRadar } from '../../ml/radar'
import { RADAR_AXES } from '../../ml/swipeDeck'
import { Button, Card, EmptyState, Skeleton } from '../../ui/kit'

const CX = 200
const CY = 154
const MAX_R = 88
const GUIDE_LEVELS = [25, 50, 75, 100]

function vertexPoint(index: number, total: number, radius: number): [number, number] {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / total
  return [Math.cos(angle) * radius, Math.sin(angle) * radius]
}

function pointsString(pts: [number, number][]): string {
  return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
}

export function RadarCard() {
  const navigate = useNavigate()
  const data = useLiveQuery(() => computeRadar(), [])
  const [mounted, setMounted] = useState(false)

  const hasData = Boolean(data && data.signals > 0)

  useEffect(() => {
    if (!hasData) {
      setMounted(false)
      return
    }
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setMounted(true))
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
    }
  }, [hasData])

  if (!data) {
    return <Skeleton className="h-72 w-full rounded-card" />
  }

  if (data.signals === 0) {
    return (
      <Card className="animate-rise p-4">
        <EmptyState
          icon={<Radar className="size-7" />}
          title="Geschmacks-Radar"
          text="Noch zu wenig Daten – koch ein paar Gerichte oder mach den Swipe"
          action={
            <Button onClick={() => navigate('/swipe')}>
              Zum Swipe
            </Button>
          }
        />
      </Card>
    )
  }

  const total = RADAR_AXES.length
  const dataCoords = RADAR_AXES.map((axis, i) => {
    const val = data.values[axis.id] ?? 0
    return vertexPoint(i, total, (val / 100) * MAX_R)
  })

  return (
    <Card className="animate-rise p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-bold">Geschmacks-Radar</h2>
          <p className="mt-0.5 text-[12px] text-ink-3">
            Ausgewertet aus <span className="num font-semibold text-ink-2">{data.signals}</span>{' '}
            {data.signals === 1 ? 'Signal' : 'Signalen'}
          </p>
        </div>
        <Button size="sm" variant="soft" onClick={() => navigate('/swipe')}>
          Swipen
        </Button>
      </div>

      <div className="mt-2">
        <svg viewBox="0 0 400 308" className="w-full select-none" role="img" aria-label="Geschmacks-Radar">
          <g transform={`translate(${CX}, ${CY})`}>
            {GUIDE_LEVELS.map((lvl) => {
              const r = (lvl / 100) * MAX_R
              const pts = RADAR_AXES.map((_, i) => vertexPoint(i, total, r))
              return (
                <polygon
                  key={lvl}
                  points={pointsString(pts)}
                  fill="none"
                  stroke="var(--vk-line)"
                  strokeWidth={lvl === 100 ? 1.25 : 1}
                  strokeDasharray={lvl === 100 ? undefined : '2 3'}
                />
              )
            })}

            {RADAR_AXES.map((_, i) => {
              const [x, y] = vertexPoint(i, total, MAX_R)
              return <line key={i} x1={0} y1={0} x2={x} y2={y} stroke="var(--vk-line)" strokeWidth={1} />
            })}

            <g
              style={{
                transform: mounted ? 'scale(1)' : 'scale(0.05)',
                opacity: mounted ? 1 : 0,
                transformOrigin: '0px 0px',
                transition: 'transform 650ms var(--ease-spring), opacity 400ms ease-out',
              }}
            >
              <polygon
                points={pointsString(dataCoords)}
                fill="var(--vk-terra)"
                fillOpacity={0.25}
                stroke="var(--vk-terra)"
                strokeWidth={2.2}
                strokeLinejoin="round"
              />
              {dataCoords.map(([x, y], i) => (
                <circle
                  key={RADAR_AXES[i].id}
                  cx={x}
                  cy={y}
                  r={3.5}
                  fill="var(--vk-terra)"
                  stroke="var(--vk-card)"
                  strokeWidth={1.5}
                />
              ))}
            </g>

            {RADAR_AXES.map((axis, i) => {
              const [x, y] = vertexPoint(i, total, MAX_R + 22)
              const anchor = Math.abs(x) < 10 ? 'middle' : x > 0 ? 'start' : 'end'
              const val = Math.round(data.values[axis.id] ?? 0)
              return (
                <g key={axis.id} transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}>
                  <text
                    textAnchor={anchor}
                    dominantBaseline="central"
                    y={-6}
                    fill="var(--vk-ink-2)"
                    fontSize={11}
                    fontWeight={600}
                  >
                    {axis.label}
                  </text>
                  <text
                    textAnchor={anchor}
                    dominantBaseline="central"
                    y={8}
                    fill="var(--vk-ink-3)"
                    fontSize={10}
                    className="num"
                  >
                    {val}
                  </text>
                </g>
              )
            })}
          </g>
        </svg>
      </div>
    </Card>
  )
}
