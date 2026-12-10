import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Minus, Plus, Recycle, X } from 'lucide-react'
import { ingredientChain } from '../../ai/tasks'
import { db } from '../../db/db'
import { daysUntil, relativeDays } from '../../lib/dates'
import type { PantryCategory, PantryItem } from '../../types'
import { Button, Chip, Sheet, aiErrorText, cx, inputClass, toast } from '../../ui/kit'
import { buildContext, storeRawRecipes } from './recipeService'

export interface ChainSheetProps {
  open: boolean
  onClose: () => void
  onCreated: (chainId: string, title: string) => void
}

const FRESH_CATS = new Set<PantryCategory>(['gemuese', 'kuehlregal', 'fleisch_fisch'])
const MAX_PRESELECTED = 4

function focusPriority(item: PantryItem, now: number): number | null {
  if (item.expiresAt != null && daysUntil(item.expiresAt, now) <= 4) return 0
  if (item.category === 'reste') return 1
  if (item.level === 'viel' && FRESH_CATS.has(item.category)) return 2
  return null
}

/** Wählt bis zu 4 Fokus-Zutaten vor: bald ablaufend (≤4 T), Reste, oder viel Vorrat bei Frische-Kategorien. */
function pickDefaultFocus(items: PantryItem[]): string[] {
  const now = Date.now()
  const candidates = items
    .map((item) => ({ item, prio: focusPriority(item, now) }))
    .filter((entry): entry is { item: PantryItem; prio: number } => entry.prio !== null)

  candidates.sort((a, b) => {
    if (a.prio !== b.prio) return a.prio - b.prio
    const expA = a.item.expiresAt ?? Number.MAX_SAFE_INTEGER
    const expB = b.item.expiresAt ?? Number.MAX_SAFE_INTEGER
    if (expA !== expB) return expA - expB
    return a.item.name.localeCompare(b.item.name, 'de')
  })

  const picked: string[] = []
  const seen = new Set<string>()
  for (const { item } of candidates) {
    const key = item.name.trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    picked.push(item.name)
    if (picked.length >= MAX_PRESELECTED) break
  }
  return picked
}

export function ChainSheet({ open, onClose, onCreated }: ChainSheetProps) {
  const pantry = useLiveQuery(() => db.pantry.toArray(), [])

  const [selectedNames, setSelectedNames] = useState<string[]>([])
  const [customNames, setCustomNames] = useState<string[]>([])
  const [customInput, setCustomInput] = useState('')
  const [portions, setPortions] = useState(2)
  const [loading, setLoading] = useState(false)

  const initializedRef = useRef(false)

  useEffect(() => {
    if (!open) {
      initializedRef.current = false
      return
    }
    if (pantry !== undefined && !initializedRef.current) {
      initializedRef.current = true
      setSelectedNames(pickDefaultFocus(pantry))
      setCustomNames([])
      setCustomInput('')
      setPortions(2)
      setLoading(false)
    }
  }, [open, pantry])

  const sortedPantry = useMemo(() => {
    const list = [...(pantry ?? [])]
    const now = Date.now()
    list.sort((a, b) => {
      const pa = focusPriority(a, now) ?? 9
      const pb = focusPriority(b, now) ?? 9
      if (pa !== pb) return pa - pb
      const expA = a.expiresAt ?? Number.MAX_SAFE_INTEGER
      const expB = b.expiresAt ?? Number.MAX_SAFE_INTEGER
      if (expA !== expB) return expA - expB
      return a.name.localeCompare(b.name, 'de')
    })
    return list
  }, [pantry])

  const toggleName = (name: string) => {
    setSelectedNames((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
    )
  }

  const handleAddCustom = () => {
    const clean = customInput.trim()
    if (!clean) return
    const existsInPantry = (pantry ?? []).some(
      (p) => p.name.trim().toLowerCase() === clean.toLowerCase(),
    )
    if (!existsInPantry && !customNames.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setCustomNames((prev) => [...prev, clean])
    }
    setSelectedNames((prev) =>
      prev.some((n) => n.toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean],
    )
    setCustomInput('')
  }

  const removeCustom = (name: string) => {
    setCustomNames((prev) => prev.filter((c) => c !== name))
    setSelectedNames((prev) => prev.filter((n) => n !== name))
  }

  const handleCreate = async () => {
    if (selectedNames.length === 0 || loading) return
    setLoading(true)
    try {
      const ctx = await buildContext({
        mode: 'vorrat',
        energy: 2,
        maxMinutes: 45,
        maxDishes: 2,
        portions,
        cravingChips: [],
      })
      const { title, days, model } = await ingredientChain(selectedNames, ctx)
      const chainId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `chain-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

      await storeRawRecipes(
        days.map((d) => d.recipe),
        {
          mode: 'kette',
          model,
          status: 'gespeichert',
          extra: (_r, i) => ({
            chainId,
            chainDay: days[i].day,
            chainTitle: title,
            why: days[i].note,
          }),
        },
      )

      onClose()
      onCreated(chainId, title)
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setLoading(false)
    }
  }

  const now = Date.now()

  return (
    <Sheet
      open={open}
      onClose={() => {
        if (!loading) onClose()
      }}
      title="Zutaten-Kette"
      footer={
        <Button
          variant="sage"
          size="lg"
          className="w-full"
          loading={loading}
          disabled={selectedNames.length === 0 || loading}
          icon={<Recycle className="size-5" />}
          onClick={handleCreate}
        >
          {loading ? 'Plane 3 Tage …' : '3-Tage-Plan machen'}
        </Button>
      }
    >
      <div className="space-y-5 pt-2">
        <p className="text-[13px] leading-relaxed text-ink-2">
          Wähle Zutaten, die in den nächsten 3 Tagen komplett weg sollen. Die Gerichte bauen aufeinander auf.
        </p>

        {/* Vorrat als Chips */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[13px] font-semibold text-ink-2">Aus deinem Vorrat</span>
            <span className="num text-[12px] font-semibold text-ink-3">
              {selectedNames.length} gewählt
            </span>
          </div>

          {sortedPantry.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {sortedPantry.map((item, idx) => {
                const active = selectedNames.includes(item.name)
                const expDays = item.expiresAt != null ? daysUntil(item.expiresAt, now) : null
                const expLabel =
                  item.expiresAt != null && expDays != null && expDays <= 4
                    ? relativeDays(item.expiresAt)
                    : null
                return (
                  <Chip
                    key={item.id ?? `${item.name}-${idx}`}
                    active={active}
                    tone="sage"
                    onClick={() => toggleName(item.name)}
                  >
                    <span>{item.name}</span>
                    {expLabel && (
                      <span className={active ? 'opacity-85' : 'text-amber'}>
                        · {expLabel}
                      </span>
                    )}
                    {!expLabel && item.category === 'reste' && (
                      <span className={active ? 'opacity-85' : 'text-terra'}>· Rest</span>
                    )}
                  </Chip>
                )
              })}
            </div>
          ) : (
            <p className="rounded-2xl border border-line bg-card px-3.5 py-3 text-[13px] text-ink-3">
              Noch nichts im Vorrat – füg unten einfach Zutaten per Text hinzu.
            </p>
          )}
        </div>

        {/* Freitext-Hinzufügen */}
        <div>
          <span className="mb-2 block text-[13px] font-semibold text-ink-2">
            Weitere Zutat hinzufügen
          </span>
          <div className="flex gap-2">
            <input
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAddCustom()
                }
              }}
              disabled={loading}
              placeholder="z. B. 1 kg Kartoffeln, Feta …"
              className={cx(inputClass, 'flex-1')}
            />
            <Button
              variant="soft"
              size="md"
              disabled={!customInput.trim() || loading}
              onClick={handleAddCustom}
            >
              Dazu
            </Button>
          </div>

          {customNames.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {customNames.map((name) => (
                <Chip
                  key={name}
                  active={selectedNames.includes(name)}
                  tone="terra"
                  onClick={() => removeCustom(name)}
                >
                  <span>{name}</span>
                  <X className="size-3.5" />
                </Chip>
              ))}
            </div>
          )}
        </div>

        {/* Portionen-Stepper */}
        <div className="flex items-center justify-between rounded-2xl border border-line bg-card px-4 py-3">
          <div>
            <p className="text-[14px] font-semibold">Portionen pro Tag</p>
            <p className="text-[12px] text-ink-3">Gilt für alle 3 Gerichte</p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label="Portionen verringern"
              disabled={loading}
              onClick={() => setPortions((p) => Math.max(1, p - 1))}
              className="tap grid size-8 place-items-center rounded-full bg-card-2 text-ink"
            >
              <Minus className="size-4" />
            </button>
            <span className="num min-w-[2rem] text-center text-[16px] font-bold">
              {portions}
            </span>
            <button
              type="button"
              aria-label="Portionen erhöhen"
              disabled={loading}
              onClick={() => setPortions((p) => Math.min(12, p + 1))}
              className="tap grid size-8 place-items-center rounded-full bg-card-2 text-ink"
            >
              <Plus className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </Sheet>
  )
}
