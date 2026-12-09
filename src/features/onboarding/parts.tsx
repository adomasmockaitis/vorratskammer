import { useEffect, useState, type FormEvent } from 'react'
import {
  Check,
  ChefHat,
  CookingPot,
  Flame,
  Gauge,
  Info,
  Plus,
  RotateCcw,
  Sandwich,
  Scale,
  Soup,
  Utensils,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { APPLIANCES, DIETS, MEASURING_TOOLS, SHELF_DEFAULTS, SHELF_GROUP_LABELS, isCustomAppliance } from '../../app/constants'
import { ACTIVITY_LABELS, computeMacroGoals } from '../../lib/macros'
import type { ActivityLevel, BodyData, Goal, Macros, Sex, ShelfItem } from '../../types'
import { Button, Card, Chip, Field, Segmented, cx, inputClass } from '../../ui/kit'

export interface ShelfDraftItem {
  name: string
  group: ShelfItem['group']
}

export const DEFAULT_BODY: BodyData = {
  sex: 'm',
  age: 28,
  heightCm: 175,
  weightKg: 75,
  activity: 'moderat',
  goal: 'halten',
}

export const DEFAULT_SHELF_NAMES = [
  'Salz',
  'Pfeffer',
  'Olivenöl',
  'Rapsöl',
  'Zucker',
  'Mehl',
  'Gemüsebrühe',
  'Paprika edelsüß',
  'Sojasauce',
  'Senf',
  'Tomatenmark',
] as const

export function createDefaultShelf(): ShelfDraftItem[] {
  const defaults = new Set<string>(DEFAULT_SHELF_NAMES)
  return SHELF_DEFAULTS.filter((item) => defaults.has(item.name)).map((item) => ({
    name: item.name,
    group: item.group,
  }))
}

const APPLIANCE_ICONS: Record<string, LucideIcon> = {
  herd: Flame,
  ofen: ChefHat,
  airfryer: Wind,
  mikrowelle: Zap,
  reiskocher: CookingPot,
  mixer: Soup,
  puerierstab: Utensils,
  wasserkocher: Zap,
  schnellkochtopf: Gauge,
  kuechenmaschine: ChefHat,
  wok: Flame,
  sandwichmaker: Sandwich,
}

const TOOL_ICONS: Record<string, LucideIcon> = {
  waage: Scale,
  messbecher: Soup,
  messloeffel: Utensils,
}

function toggleList(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
}

export function ApplianceSelector({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const [customName, setCustomName] = useState('')
  // eigene Geräte = alles in value, das keine bekannte ID ist (wird als Name gespeichert)
  const customs = value.filter(isCustomAppliance)
  const items = [...APPLIANCES.map((a) => ({ id: a.id as string, label: a.label as string })), ...customs.map((c) => ({ id: c, label: c }))]

  const addCustom = (e: FormEvent) => {
    e.preventDefault()
    const clean = customName.trim()
    if (!clean) return
    const known = APPLIANCES.find((a) => a.label.toLowerCase() === clean.toLowerCase() || a.id === clean.toLowerCase())
    const id = known ? known.id : clean
    if (!value.some((v) => v.toLowerCase() === id.toLowerCase())) onChange([...value, id])
    setCustomName('')
  }

  return (
    <div className="space-y-3">
      <form onSubmit={addCustom} className="flex gap-2">
        <input
          type="text"
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
          placeholder="Eigenes Gerät, z. B. Sous-Vide-Stick …"
          className={cx(inputClass, 'h-11 flex-1')}
        />
        <Button type="submit" variant="primary" size="sm" className="h-11 rounded-2xl px-4" icon={<Plus className="size-4" />}>
          Dazu
        </Button>
      </form>
    <div className="grid grid-cols-2 gap-2.5">
      {items.map((item) => {
        const active = value.includes(item.id)
        const Icon = APPLIANCE_ICONS[item.id] ?? Utensils
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(toggleList(value, item.id))}
            className={cx(
              'tap flex min-h-[60px] items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-3 text-left transition-colors',
              active ? 'border-terra bg-terra-soft text-terra' : 'border-line bg-card text-ink-2',
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Icon className="size-4.5 shrink-0" />
              <span className="truncate text-[14px] font-semibold">{item.label}</span>
            </span>
            <span
              className={cx(
                'grid size-5 shrink-0 place-items-center rounded-full border transition-colors',
                active ? 'border-terra bg-terra text-white' : 'border-line bg-bg text-transparent',
              )}
            >
              <Check className="size-3" strokeWidth={3} />
            </span>
          </button>
        )
      })}
    </div>
    </div>
  )
}

export function MeasuringToolSelector({
  value,
  onChange,
  showHint = true,
}: {
  value: string[]
  onChange: (next: string[]) => void
  showHint?: boolean
}) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {MEASURING_TOOLS.map((tool) => {
          const active = value.includes(tool.id)
          const Icon = TOOL_ICONS[tool.id] ?? Scale
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onChange(toggleList(value, tool.id))}
              className={cx(
                'tap flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 text-left transition-colors',
                active ? 'border-sage bg-sage-soft text-sage' : 'border-line bg-card text-ink-2',
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Icon className="size-4 shrink-0" />
                <span className="truncate text-[14px] font-semibold">{tool.label}</span>
              </span>
              <span
                className={cx(
                  'grid size-5 shrink-0 place-items-center rounded-full border transition-colors',
                  active ? 'border-sage bg-sage text-white' : 'border-line bg-bg text-transparent',
                )}
              >
                <Check className="size-3" strokeWidth={3} />
              </span>
            </button>
          )
        })}
      </div>
      {showHint && (
        <div className="flex items-start gap-2.5 rounded-2xl bg-card-2 px-3.5 py-2.5 text-[13px] text-ink-2">
          <Info className="mt-0.5 size-4 shrink-0 text-ink-3" />
          <p>Fehlende Werkzeuge werden in Rezepten automatisch in Tasse, EL und TL umgerechnet.</p>
        </div>
      )}
    </div>
  )
}

const SHELF_GROUPS: ShelfItem['group'][] = ['basis', 'oel_essig', 'gewuerz', 'sauce']

export function ShelfEditor({ value, onChange }: { value: ShelfDraftItem[]; onChange: (next: ShelfDraftItem[]) => void }) {
  const [customName, setCustomName] = useState('')
  const [customGroup, setCustomGroup] = useState<ShelfItem['group']>('gewuerz')

  const selectedByName = new Map(value.map((i) => [i.name.toLowerCase(), i]))
  const defaultNameSet = new Set(SHELF_DEFAULTS.map((d) => d.name.toLowerCase()))

  const toggleItem = (item: ShelfDraftItem) => {
    const key = item.name.toLowerCase()
    if (selectedByName.has(key)) {
      onChange(value.filter((x) => x.name.toLowerCase() !== key))
    } else {
      onChange([...value, item])
    }
  }

  const addCustom = (e: FormEvent) => {
    e.preventDefault()
    const clean = customName.trim()
    if (!clean) return
    const key = clean.toLowerCase()
    if (selectedByName.has(key)) {
      setCustomName('')
      return
    }
    const matchingDefault = SHELF_DEFAULTS.find((d) => d.name.toLowerCase() === key)
    const nextItem: ShelfDraftItem = matchingDefault
      ? { name: matchingDefault.name, group: matchingDefault.group }
      : { name: clean, group: customGroup }
    onChange([...value, nextItem])
    setCustomName('')
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 rounded-2xl bg-sage-soft px-3.5 py-2.5 text-[13px] font-medium text-sage">
        <Info className="mt-0.5 size-4 shrink-0" />
        <p>Wird nie automatisch ausgebucht – nur du markierst, wenn was fast leer ist.</p>
      </div>

      <Card className="p-3.5">
        <form onSubmit={addCustom} className="space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Eigenes Gewürz oder Sauce..."
              className={cx(inputClass, 'h-11 flex-1')}
            />
            <Button type="submit" variant="sage" size="sm" className="h-11 rounded-2xl px-4" icon={<Plus className="size-4" />}>
              Dazu
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SHELF_GROUPS.map((g) => (
              <Chip key={g} tone="sage" active={customGroup === g} onClick={() => setCustomGroup(g)} className="h-8 px-3 text-[12px]">
                {SHELF_GROUP_LABELS[g]}
              </Chip>
            ))}
          </div>
        </form>
      </Card>

      {SHELF_GROUPS.map((group) => {
        const defaultsInGroup = SHELF_DEFAULTS.filter((d) => d.group === group)
        const customsInGroup = value.filter((v) => v.group === group && !defaultNameSet.has(v.name.toLowerCase()))
        const entries: ShelfDraftItem[] = [
          ...defaultsInGroup.map((d) => ({ name: d.name, group: d.group })),
          ...customsInGroup,
        ]
        return (
          <div key={group}>
            <p className="mb-2 text-[13px] font-semibold text-ink-3">{SHELF_GROUP_LABELS[group]}</p>
            <div className="flex flex-wrap gap-2">
              {entries.map((entry) => {
                const active = selectedByName.has(entry.name.toLowerCase())
                return (
                  <button
                    key={`${group}-${entry.name}`}
                    type="button"
                    onClick={() => toggleItem(entry)}
                    className={cx(
                      'tap inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors',
                      active ? 'border-sage bg-sage-soft text-sage' : 'border-line bg-card text-ink-2',
                    )}
                  >
                    {active && <Check className="size-3.5" strokeWidth={2.5} />}
                    <span>{entry.name}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

const MACRO_FIELDS: { key: keyof Macros; label: string; unit: string; color: string }[] = [
  { key: 'kcal', label: 'Kalorien', unit: 'kcal', color: 'text-terra' },
  { key: 'protein', label: 'Protein', unit: 'g', color: 'text-sage' },
  { key: 'carbs', label: 'Carbs', unit: 'g', color: 'text-amber' },
  { key: 'fat', label: 'Fett', unit: 'g', color: 'text-berry' },
  { key: 'fiber', label: 'Ballaststoffe', unit: 'g', color: 'text-ink-2' },
]

export function MacroGoalEditor({
  body,
  goals,
  onChange,
}: {
  body: BodyData
  goals: Macros
  onChange: (body: BodyData, goals: Macros) => void
}) {
  const recommended = computeMacroGoals(body)
  const differsFromFormula =
    goals.kcal !== recommended.kcal ||
    goals.protein !== recommended.protein ||
    goals.carbs !== recommended.carbs ||
    goals.fat !== recommended.fat ||
    goals.fiber !== recommended.fiber

  const updateBody = (patch: Partial<BodyData>) => {
    const nextBody: BodyData = { ...body, ...patch }
    onChange(nextBody, computeMacroGoals(nextBody))
  }

  const updateBodyNumber = (field: 'age' | 'heightCm' | 'weightKg', raw: string) => {
    const n = Number(raw)
    if (!Number.isFinite(n) || n <= 0) return
    updateBody({ [field]: Math.round(n) })
  }

  const updateGoalNumber = (field: keyof Macros, raw: string) => {
    const n = Number(raw)
    if (!Number.isFinite(n) || n < 0) return
    onChange(body, { ...goals, [field]: Math.round(n) })
  }

  return (
    <div className="space-y-4">
      <Field label="Geschlecht">
        <Segmented<Sex>
          value={body.sex}
          onChange={(sex) => updateBody({ sex })}
          options={[
            { value: 'm', label: 'Männlich' },
            { value: 'w', label: 'Weiblich' },
          ]}
        />
      </Field>

      <div className="grid grid-cols-3 gap-2.5">
        <Field label="Alter">
          <input
            type="number"
            inputMode="numeric"
            min={12}
            max={110}
            value={body.age}
            onChange={(e) => updateBodyNumber('age', e.target.value)}
            className={cx(inputClass, 'num px-3 text-center')}
          />
        </Field>
        <Field label="Größe (cm)">
          <input
            type="number"
            inputMode="numeric"
            min={100}
            max={240}
            value={body.heightCm}
            onChange={(e) => updateBodyNumber('heightCm', e.target.value)}
            className={cx(inputClass, 'num px-3 text-center')}
          />
        </Field>
        <Field label="Gewicht (kg)">
          <input
            type="number"
            inputMode="numeric"
            min={30}
            max={250}
            value={body.weightKg}
            onChange={(e) => updateBodyNumber('weightKg', e.target.value)}
            className={cx(inputClass, 'num px-3 text-center')}
          />
        </Field>
      </div>

      <Field label="Aktivität">
        <div className="flex flex-wrap gap-2">
          {(Object.entries(ACTIVITY_LABELS) as [ActivityLevel, string][]).map(([key, label]) => (
            <Chip key={key} tone="sage" active={body.activity === key} onClick={() => updateBody({ activity: key })}>
              {label}
            </Chip>
          ))}
        </div>
      </Field>

      <Field label="Ziel">
        <Segmented<Goal>
          value={body.goal}
          onChange={(goal) => updateBody({ goal })}
          options={[
            { value: 'abnehmen', label: 'Abnehmen' },
            { value: 'halten', label: 'Halten' },
            { value: 'aufbauen', label: 'Aufbauen' },
          ]}
        />
      </Field>

      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[14px] font-bold">Deine Tagesziele</p>
          {differsFromFormula && (
            <button
              type="button"
              onClick={() => onChange(body, recommended)}
              className="tap inline-flex items-center gap-1 text-[12px] font-semibold text-terra"
            >
              <RotateCcw className="size-3.5" />
              Neu berechnen
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {MACRO_FIELDS.map((f, idx) => (
            <label
              key={f.key}
              className={cx('rounded-2xl bg-card-2 px-3 py-2.5', idx === 0 && 'col-span-2 sm:col-span-1')}
            >
              <span className={cx('block text-[11px] font-semibold uppercase tracking-wide', f.color)}>{f.label}</span>
              <div className="mt-1 flex items-baseline gap-1">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={goals[f.key]}
                  onChange={(e) => updateGoalNumber(f.key, e.target.value)}
                  className="num w-full bg-transparent text-[20px] font-bold text-ink outline-none"
                />
                <span className="text-[12px] text-ink-3">{f.unit}</span>
              </div>
            </label>
          ))}
        </div>
      </Card>
    </div>
  )
}

function formatDietLabel(d: string): string {
  return d.charAt(0).toUpperCase() + d.slice(1)
}

function parseDislikes(raw: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of raw.split(',')) {
    const clean = part.trim()
    if (!clean) continue
    const key = clean.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      out.push(clean)
    }
  }
  return out
}

export function DietEditor({
  diet,
  dislikes,
  onChange,
}: {
  diet: string[]
  dislikes: string[]
  onChange: (diet: string[], dislikes: string[]) => void
}) {
  const [dislikesText, setDislikesText] = useState(() => dislikes.join(', '))

  useEffect(() => {
    const currentParsed = parseDislikes(dislikesText).join('|').toLowerCase()
    const propParsed = dislikes.join('|').toLowerCase()
    if (currentParsed !== propParsed) {
      setDislikesText(dislikes.join(', '))
    }
  }, [dislikes])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {DIETS.map((item) => (
          <Chip key={item} tone="terra" active={diet.includes(item)} onClick={() => onChange(toggleList(diet, item), dislikes)}>
            {formatDietLabel(item)}
          </Chip>
        ))}
      </div>

      <Field label="Abneigungen" hint="Kommagetrennt, z. B. Koriander, Oliven, Rosenkohl">
        <input
          type="text"
          value={dislikesText}
          onChange={(e) => {
            const raw = e.target.value
            setDislikesText(raw)
            onChange(diet, parseDislikes(raw))
          }}
          placeholder="Was kommt dir nicht auf den Teller?"
          className={inputClass}
        />
      </Field>
    </div>
  )
}
