import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Lock, Plus, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react'
import { db } from '../../db/db'
import { deleteBubble, upsertBubble } from '../../ml/actions'
import type { PreferenceBubble } from '../../types'
import {
  Button,
  Card,
  Segmented,
  Sheet,
  Toggle,
  cx,
  inputClass,
  toast,
} from '../../ui/kit'

export function BubblesCard() {
  const prefs = useLiveQuery(() => db.preferences.toArray(), [])
  const [label, setLabel] = useState('')
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)

  const sorted = [...(prefs ?? [])].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'mag' ? -1 : 1
    return (b.weight || 1) - (a.weight || 1)
  })

  const editing = sorted.find((p) => p.id === editingId) ?? null

  async function handleAdd(kind: PreferenceBubble['kind']) {
    const clean = label.trim()
    if (!clean || saving) return
    setSaving(true)
    try {
      await upsertBubble(clean, kind)
      setLabel('')
      toast(kind === 'mag' ? `„${clean}“ als Vorliebe gemerkt` : `„${clean}“ als Abneigung gemerkt`)
    } finally {
      setSaving(false)
    }
  }

  async function handleUpdate(id: number, patch: Partial<PreferenceBubble>) {
    await db.preferences.update(id, patch)
  }

  async function handleDelete(p: PreferenceBubble) {
    if (p.id == null) return
    await deleteBubble(p.id)
    setEditingId(null)
    toast(`„${p.label}“ gelöscht`)
  }

  return (
    <Card className="animate-rise p-5 [animation-delay:120ms]">
      <div>
        <h2 className="text-[17px] font-bold">Vorlieben &amp; Sperren</h2>
        <p className="mt-0.5 text-[12px] text-ink-3">
          Zutaten, Küchen oder Aromen, die dein Geschmacksprofil steuern
        </p>
      </div>

      <div className="mt-3 space-y-2.5">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void handleAdd('mag')
            }
          }}
          placeholder="z. B. Knoblauch, Koriander, Thai…"
          className={inputClass}
        />
        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="sage"
            disabled={!label.trim() || saving}
            icon={<ThumbsUp className="size-3.5" />}
            onClick={() => void handleAdd('mag')}
          >
            Mag ich
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={!label.trim() || saving}
            icon={<ThumbsDown className="size-3.5" />}
            onClick={() => void handleAdd('mag_nicht')}
          >
            Mag ich nicht
          </Button>
        </div>
      </div>

      {sorted.length === 0 ? (
        <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-dashed border-line bg-bg px-4 py-3 text-[13px] text-ink-3">
          <Plus className="size-4 shrink-0" />
          <span>Noch keine Bubbles angelegt – füg oben einfach etwas hinzu.</span>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {sorted.map((p) => {
            const w = Math.min(2, Math.max(0.5, p.weight || 1))
            const fontSize = 12 + (w - 0.5) * 3
            const padX = 11 + (w - 0.5) * 4
            const padY = 5 + (w - 0.5) * 2.5
            const isLike = p.kind === 'mag'
            return (
              <button
                key={p.id ?? p.label}
                type="button"
                onClick={() => p.id != null && setEditingId(p.id)}
                style={{
                  fontSize: `${fontSize.toFixed(1)}px`,
                  paddingLeft: `${padX.toFixed(1)}px`,
                  paddingRight: `${padX.toFixed(1)}px`,
                  paddingTop: `${padY.toFixed(1)}px`,
                  paddingBottom: `${padY.toFixed(1)}px`,
                }}
                className={cx(
                  'tap inline-flex items-center gap-1.5 rounded-full border font-semibold leading-tight',
                  isLike
                    ? 'border-sage/20 bg-sage-soft text-sage'
                    : 'border-berry/25 bg-berry/10 text-berry',
                )}
              >
                {p.locked && <Lock className="size-3.5 shrink-0" />}
                <span>{p.label}</span>
              </button>
            )
          })}
        </div>
      )}

      <Sheet
        open={editing !== null}
        onClose={() => setEditingId(null)}
        title={editing?.label}
        footer={
          editing && (
            <Button
              variant="danger"
              size="lg"
              className="w-full"
              icon={<Trash2 className="size-4" />}
              onClick={() => void handleDelete(editing)}
            >
              Bubble löschen
            </Button>
          )
        }
      >
        {editing && editing.id != null && (
          <div className="space-y-5 pt-2">
            <div>
              <p className="mb-2 text-[13px] font-semibold text-ink-2">Richtung</p>
              <Segmented
                value={editing.kind}
                onChange={(kind) => void handleUpdate(editing.id!, { kind })}
                options={[
                  { value: 'mag', label: 'Mag ich' },
                  { value: 'mag_nicht', label: 'Mag ich nicht' },
                ]}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card p-3.5">
              <div>
                <p className="text-[14px] font-semibold">Sperren</p>
                <p className="text-[12px] text-ink-3">Gesperrte Sachen kommen nie in Vorschläge</p>
              </div>
              <Toggle
                checked={editing.locked}
                label="Sperren"
                onChange={(locked) => void handleUpdate(editing.id!, { locked })}
              />
            </div>

            <div className="rounded-2xl border border-line bg-card p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[14px] font-semibold">Gewicht</span>
                <span className="num rounded-full bg-card-2 px-2.5 py-0.5 text-[13px] font-bold text-ink">
                  {(editing.weight || 1).toFixed(1).replace('.', ',')}×
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.1}
                value={editing.weight || 1}
                onChange={(e) => void handleUpdate(editing.id!, { weight: Number(e.target.value) })}
                aria-label="Gewicht der Vorliebe"
                className="w-full accent-terra"
              />
              <div className="mt-1 flex justify-between text-[11px] text-ink-3">
                <span>Leicht (0,5)</span>
                <span>Standard (1,0)</span>
                <span>Stark (2,0)</span>
              </div>
            </div>
          </div>
        )}
      </Sheet>
    </Card>
  )
}
