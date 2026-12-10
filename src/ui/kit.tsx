/**
 * UI-Kit: kleine, wiederverwendbare Bausteine im "Warm Editorial Kitchen"-Stil.
 * Farben nur über Tokens (bg, card, card-2, line, ink, ink-2, ink-3, terra, sage, amber, berry).
 */
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X, Loader2 } from 'lucide-react'
import type { Macros } from '../types'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ---------- Layout ----------

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('mx-auto w-full max-w-xl px-4 pt-safe pb-32', className)}>{children}</div>
}

export function PageHeader({ eyebrow, title, right }: { eyebrow?: string; title: string; right?: ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3 pt-6 pb-4">
      <div className="min-w-0">
        {eyebrow && <p className="text-[13px] font-medium text-ink-3">{eyebrow}</p>}
        <h1 className="truncate text-[28px] leading-tight font-bold">{title}</h1>
      </div>
      {right}
    </header>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-7 mb-3 flex items-center justify-between">
      <h2 className="text-[17px] font-bold">{children}</h2>
      {action}
    </div>
  )
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  const cls = cx('rounded-card border border-line bg-card shadow-card', onClick && 'tap cursor-pointer w-full text-left', className ?? 'p-4')
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls}>
        {children}
      </button>
    )
  return <div className={cls}>{children}</div>
}

// ---------- Buttons ----------

type Variant = 'primary' | 'sage' | 'soft' | 'ghost' | 'outline' | 'danger'

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: ReactNode }) {
  const v: Record<Variant, string> = {
    primary: 'bg-terra text-white shadow-[0_6px_20px_-8px_var(--vk-terra)]',
    sage: 'bg-sage text-white',
    soft: 'bg-card-2 text-ink',
    ghost: 'text-ink-2 hover:bg-card-2',
    outline: 'border border-line bg-card text-ink',
    danger: 'bg-berry/10 text-berry',
  }
  const s = { sm: 'h-9 px-3.5 text-[13px] rounded-full', md: 'h-12 px-5 text-[15px] rounded-2xl', lg: 'h-14 px-6 text-[16px] rounded-2xl' }
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        'tap inline-flex items-center justify-center gap-2 font-semibold select-none disabled:opacity-50',
        v[variant],
        s[size],
        className,
      )}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  )
}

export function IconButton({ children, label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      {...rest}
      aria-label={label}
      title={label}
      className={cx('tap grid size-10 place-items-center rounded-full bg-card-2 text-ink-2', className)}
    >
      {children}
    </button>
  )
}

// ---------- Chips & Segmented ----------

export function Chip({
  active,
  onClick,
  children,
  tone = 'terra',
  className,
}: {
  active?: boolean
  onClick?: () => void
  children: ReactNode
  tone?: 'terra' | 'sage'
  className?: string
}) {
  const on = tone === 'terra' ? 'bg-terra text-white border-terra' : 'bg-sage text-white border-sage'
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'tap inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium',
        active ? on : 'border-line bg-card text-ink-2',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  className?: string
}) {
  return (
    <div className={cx('flex rounded-2xl bg-card-2 p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx(
            'tap flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-[14px] font-semibold',
            value === o.value ? 'bg-card text-ink shadow-card' : 'text-ink-3',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors', checked ? 'bg-sage' : 'bg-line')}
    >
      <span
        className={cx(
          'absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform duration-200',
          checked && 'translate-x-5',
        )}
      />
    </button>
  )
}

// ---------- Inputs ----------

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] text-ink-3">{hint}</span>}
    </label>
  )
}

export const inputClass =
  'h-12 w-full rounded-2xl border border-line bg-card px-4 text-[15px] text-ink placeholder:text-ink-3 outline-none focus:border-terra'

// ---------- Sheet (Bottom Sheet) ----------

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="animate-fade absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="animate-sheet relative flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-[28px] bg-bg shadow-float">
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line" />
        <div className="flex items-center justify-between px-5 pt-3 pb-2">
          <h3 className="text-[19px] font-bold">{title}</h3>
          <IconButton label="Schließen" onClick={onClose} className="size-9">
            <X className="size-4" />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-5">{children}</div>
        {footer && <div className="border-t border-line px-5 pt-3 pb-[max(env(safe-area-inset-bottom),16px)]">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

// ---------- Fortschritt & Makros ----------

export function Ring({
  value,
  max,
  size = 120,
  stroke = 11,
  color = 'var(--vk-terra)',
  children,
}: {
  value: number
  max: number
  size?: number
  stroke?: number
  color?: string
  children?: ReactNode
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const p = max > 0 ? Math.min(1, value / max) : 0
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--vk-card-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - p)}
          style={{ transition: 'stroke-dashoffset 700ms var(--ease-spring)' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}

export function Bar({ value, max, color = 'var(--vk-sage)', className }: { value: number; max: number; color?: string; className?: string }) {
  const p = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className={cx('h-1.5 overflow-hidden rounded-full bg-card-2', className)}>
      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${p}%`, background: color }} />
    </div>
  )
}

export const MACRO_COLORS = {
  kcal: 'var(--vk-terra)',
  protein: 'var(--vk-sage)',
  carbs: 'var(--vk-amber)',
  fat: 'var(--vk-berry)',
  fiber: 'var(--vk-ink-3)',
}

/** Kompakte Makro-Zeile für Rezeptkarten: kcal + gestapelter P/C/F-Balken. */
export function MacroMini({ m, className }: { m: Macros; className?: string }) {
  const pc = m.protein * 4
  const cc = m.carbs * 4
  const fc = m.fat * 9
  const tot = pc + cc + fc || 1
  return (
    <div className={cx('flex items-center gap-3', className)}>
      <span className="num text-[13px] font-bold">{Math.round(m.kcal)} kcal</span>
      <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-card-2">
        <div style={{ width: `${(pc / tot) * 100}%`, background: MACRO_COLORS.protein }} />
        <div style={{ width: `${(cc / tot) * 100}%`, background: MACRO_COLORS.carbs }} />
        <div style={{ width: `${(fc / tot) * 100}%`, background: MACRO_COLORS.fat }} />
      </div>
      <span className="num text-[12px] text-ink-3">
        <b className="text-sage">{Math.round(m.protein)}</b> P · {Math.round(m.carbs)} C · {Math.round(m.fat)} F
      </span>
    </div>
  )
}

// ---------- Zustände ----------

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-4 grid size-16 place-items-center rounded-3xl bg-card-2 text-ink-3">{icon}</div>
      <p className="text-[16px] font-bold">{title}</p>
      {text && <p className="mt-1 max-w-xs text-[14px] text-ink-3">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton rounded-2xl', className)} />
}

// ---------- Toast ----------

type ToastMsg = { id: number; text: string; tone: 'ok' | 'error' | 'info' }
let pushToast: ((t: Omit<ToastMsg, 'id'>) => void) | null = null

export function toast(text: string, tone: ToastMsg['tone'] = 'ok') {
  pushToast?.({ text, tone })
}

export function ToastHost() {
  const [items, setItems] = useState<ToastMsg[]>([])
  useEffect(() => {
    pushToast = (t) => {
      const id = Date.now() + Math.random()
      setItems((x) => [...x, { ...t, id }])
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3200)
    }
    return () => {
      pushToast = null
    }
  }, [])
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 px-4 pt-[max(env(safe-area-inset-top),12px)]">
      {items.map((t) => (
        <div
          key={t.id}
          className={cx(
            'animate-rise rounded-2xl px-4 py-3 text-[14px] font-medium shadow-float',
            t.tone === 'error' ? 'bg-berry text-white' : t.tone === 'info' ? 'bg-ink text-bg' : 'bg-sage text-white',
          )}
        >
          {t.text}
        </div>
      ))}
    </div>,
    document.body,
  )
}

/** Einheitliche Fehlermeldung für KI-Fehler. */
export function aiErrorText(e: unknown) {
  const err = e as Error
  if (err?.name === 'AiKeyError') return 'Dein API-Key fehlt oder wurde abgelehnt. Schau im Profil nach.'
  if (err?.name === 'AiExhaustedError') return err.message
  if (err?.name === 'AbortError') return 'Abgebrochen.'
  return err?.message || 'Da ist was schiefgelaufen.'
}
