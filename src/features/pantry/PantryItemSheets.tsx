import { useEffect, useState, type FormEvent } from 'react'
import { ShoppingCart, Trash2 } from 'lucide-react'
import { LEVEL_LABELS, PANTRY_CATEGORY_LABELS } from '../../app/constants'
import { db } from '../../db/db'
import { findFood } from '../../lib/nutrition'
import type { PantryCategory, PantryItem, StockLevel } from '../../types'
import { Button, Field, Segmented, Sheet, inputClass, toast } from '../../ui/kit'
import {
  addToShoppingList,
  dateInputToTimestamp,
  estimateShelfLifeDays,
  expiresAtFromDays,
  guessCategory,
  timestampToDateInput,
} from './pantryService'

const LEVEL_OPTIONS: { value: StockLevel; label: string }[] = [
  { value: 'viel', label: LEVEL_LABELS.viel },
  { value: 'wenig', label: LEVEL_LABELS.wenig },
  { value: 'fast_leer', label: LEVEL_LABELS.fast_leer },
]

const CATEGORY_ENTRIES = Object.entries(PANTRY_CATEGORY_LABELS) as [PantryCategory, string][]

export function QuickAddSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState('')
  const [category, setCategory] = useState<PantryCategory>('sonstiges')
  const [categoryManual, setCategoryManual] = useState(false)
  const [level, setLevel] = useState<StockLevel>('viel')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) {
      setName('')
      setCategory('sonstiges')
      setCategoryManual(false)
      setLevel('viel')
    }
  }, [open])

  const matchedFood = name.trim() ? findFood(name) : undefined

  function handleNameChange(next: string) {
    setName(next)
    if (!categoryManual) {
      setCategory(guessCategory(next))
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    setSaving(true)
    try {
      const now = Date.now()
      const days = estimateShelfLifeDays(trimmed)
      await db.pantry.add({
        name: trimmed,
        category,
        level,
        addedAt: now,
        expiresAt: expiresAtFromDays(days, now),
        source: 'manuell',
      })
      toast('Im Vorrat gespeichert')
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Schnell hinzufügen">
      <form onSubmit={handleSubmit} className="space-y-4 pt-1">
        <Field
          label="Was hast du da?"
          hint={
            matchedFood?.shelfLifeDays
              ? `Geschätzte Haltbarkeit: ${matchedFood.shelfLifeDays} Tage`
              : undefined
          }
        >
          <input
            type="text"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="z. B. Paprika, Hafermilch, Feta …"
            className={inputClass}
            autoFocus
          />
        </Field>

        <Field label="Kategorie">
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value as PantryCategory)
              setCategoryManual(true)
            }}
            className={inputClass}
          >
            {CATEGORY_ENTRIES.map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Menge">
          <Segmented value={level} onChange={setLevel} options={LEVEL_OPTIONS} />
        </Field>

        <div className="pt-2">
          <Button type="submit" variant="sage" className="w-full" loading={saving} disabled={!name.trim()}>
            In den Vorrat
          </Button>
        </div>
      </form>
    </Sheet>
  )
}

export function EditPantrySheet({ item, onClose }: { item: PantryItem | null; onClose: () => void }) {
  const [name, setName] = useState('')
  const [category, setCategory] = useState<PantryCategory>('sonstiges')
  const [level, setLevel] = useState<StockLevel>('viel')
  const [expiresDate, setExpiresDate] = useState('')
  const [priceText, setPriceText] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!item) return
    setName(item.name)
    setCategory(item.category)
    setLevel(item.level)
    setExpiresDate(timestampToDateInput(item.expiresAt))
    setPriceText(item.price != null ? item.price.toFixed(2).replace('.', ',') : '')
  }, [item])

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!item?.id) return
    const trimmed = name.trim()
    if (!trimmed) return
    setSaving(true)
    try {
      const parsedPrice = priceText.trim() ? Number(priceText.trim().replace(',', '.')) : undefined
      const validPrice = parsedPrice != null && Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : undefined
      await db.pantry.update(item.id, {
        name: trimmed,
        category,
        level,
        expiresAt: dateInputToTimestamp(expiresDate),
        price: validPrice,
      })
      toast('Passt so')
      onClose()
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!item?.id) return
    await db.pantry.delete(item.id)
    toast('Aus dem Vorrat entfernt', 'info')
    onClose()
  }

  async function handleShopping() {
    const res = await addToShoppingList(name || item?.name || '')
    toast(res === 'added' ? 'Auf der Einkaufsliste' : 'Steht schon auf der Einkaufsliste', res === 'added' ? 'ok' : 'info')
  }

  return (
    <Sheet
      open={item != null}
      onClose={onClose}
      title="Eintrag bearbeiten"
      footer={
        <div className="flex items-center gap-2">
          <Button type="button" variant="danger" onClick={handleDelete} aria-label="Eintrag löschen">
            <Trash2 className="size-4" />
            Löschen
          </Button>
          <Button type="submit" form="edit-pantry-form" variant="primary" className="flex-1" loading={saving} disabled={!name.trim()}>
            Speichern
          </Button>
        </div>
      }
    >
      <form id="edit-pantry-form" onSubmit={handleSave} className="space-y-4 pt-1">
        <Field label="Name">
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>

        <Field label="Kategorie">
          <select value={category} onChange={(e) => setCategory(e.target.value as PantryCategory)} className={inputClass}>
            {CATEGORY_ENTRIES.map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Bestand">
          <Segmented value={level} onChange={setLevel} options={LEVEL_OPTIONS} />
        </Field>

        {level === 'fast_leer' && (
          <Button
            type="button"
            variant="soft"
            size="sm"
            icon={<ShoppingCart className="size-4 text-sage" />}
            onClick={handleShopping}
            className="w-full"
          >
            Auf Einkaufsliste
          </Button>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Ablaufdatum">
            <input type="date" value={expiresDate} onChange={(e) => setExpiresDate(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Preis (€)">
            <input
              type="text"
              inputMode="decimal"
              value={priceText}
              onChange={(e) => setPriceText(e.target.value)}
              placeholder="z. B. 1,99"
              className={inputClass}
            />
          </Field>
        </div>
      </form>
    </Sheet>
  )
}
