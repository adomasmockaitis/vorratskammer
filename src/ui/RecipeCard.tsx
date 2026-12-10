import {
  Clock,
  CookingPot,
  Soup,
  Salad,
  Flame,
  Sandwich,
  Zap,
  Cookie,
  Croissant,
  Utensils,
  Wheat,
  Leaf,
  Sparkles,
  Euro,
  Check,
  ShoppingBasket,
  type LucideIcon,
} from 'lucide-react'
import type { Recipe, RecipeCategory } from '../types'
import { MacroMini, cx } from './kit'

/**
 * Kategorie-Optik: Farbverlauf + feines Muster + Minimal-Icon.
 * Ersetzt Rezeptfotos (keine KI-Bilder im Free Tier).
 */
export const CATEGORY_STYLE: Record<RecipeCategory, { label: string; icon: LucideIcon; from: string; to: string; ink: string; pattern: 'dots' | 'waves' | 'grid' | 'rays' }> = {
  pasta: { label: 'Pasta', icon: Wheat, from: '#F6D9B8', to: '#EDB98A', ink: '#7A3E12', pattern: 'waves' },
  bowl: { label: 'Bowl', icon: Salad, from: '#D7E8D3', to: '#A9CDA8', ink: '#2E5B3F', pattern: 'dots' },
  onepot: { label: 'One-Pot', icon: CookingPot, from: '#F3CDB9', to: '#E59A78', ink: '#7C2E14', pattern: 'rays' },
  mexikanisch: { label: 'Mexikanisch', icon: Flame, from: '#F8D5A4', to: '#E8896A', ink: '#7A2A12', pattern: 'grid' },
  asiatisch: { label: 'Asiatisch', icon: Utensils, from: '#F1D8D8', to: '#D99A9A', ink: '#6E2430', pattern: 'waves' },
  curry: { label: 'Curry', icon: Soup, from: '#F7E0A6', to: '#E3B54F', ink: '#6A4A0A', pattern: 'dots' },
  suppe: { label: 'Suppe', icon: Soup, from: '#F2E3CF', to: '#DDBF97', ink: '#5E4223', pattern: 'rays' },
  salat: { label: 'Salat', icon: Leaf, from: '#E2EED6', to: '#B6D39C', ink: '#36541E', pattern: 'dots' },
  ofen: { label: 'Ofen', icon: Flame, from: '#EFD2C1', to: '#C98466', ink: '#5E2914', pattern: 'grid' },
  fruehstueck: { label: 'Frühstück', icon: Croissant, from: '#FBE8C4', to: '#F1C981', ink: '#6E4A0E', pattern: 'rays' },
  schnell: { label: 'Schnell', icon: Zap, from: '#E8E1F3', to: '#BBA9DC', ink: '#3F2C66', pattern: 'grid' },
  snack: { label: 'Snack', icon: Cookie, from: '#F4DFCF', to: '#DDB08E', ink: '#5E3517', pattern: 'dots' },
  sonstiges: { label: 'Gericht', icon: Sandwich, from: '#ECE6DC', to: '#CFC3B1', ink: '#4A3F31', pattern: 'waves' },
}

function Pattern({ kind, color }: { kind: string; color: string }) {
  const id = `p-${kind}`
  return (
    <svg className="absolute inset-0 h-full w-full opacity-[0.16]" aria-hidden>
      <defs>
        {kind === 'dots' && (
          <pattern id={id} width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.6" fill={color} />
          </pattern>
        )}
        {kind === 'grid' && (
          <pattern id={id} width="18" height="18" patternUnits="userSpaceOnUse">
            <path d="M18 0H0V18" fill="none" stroke={color} strokeWidth="1" />
          </pattern>
        )}
        {kind === 'waves' && (
          <pattern id={id} width="28" height="12" patternUnits="userSpaceOnUse">
            <path d="M0 6c7-6 7 6 14 0s7 6 14 0" fill="none" stroke={color} strokeWidth="1.4" />
          </pattern>
        )}
        {kind === 'rays' && (
          <pattern id={id} width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <path d="M0 0V16" stroke={color} strokeWidth="1.2" />
          </pattern>
        )}
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}

export function RecipeHero({ recipe, className, big }: { recipe: Pick<Recipe, 'category' | 'title' | 'cuisine'>; className?: string; big?: boolean }) {
  const st = CATEGORY_STYLE[recipe.category] ?? CATEGORY_STYLE.sonstiges
  const Icon = st.icon
  return (
    <div
      className={cx('relative overflow-hidden', big ? 'h-44' : 'h-28', className)}
      style={{ background: `linear-gradient(135deg, ${st.from}, ${st.to})` }}
    >
      <Pattern kind={st.pattern} color={st.ink} />
      <Icon
        className={cx('absolute -right-3 -bottom-4 opacity-25', big ? 'size-40' : 'size-28')}
        style={{ color: st.ink }}
        strokeWidth={1.25}
      />
      <span
        className="absolute top-3 left-3 rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase backdrop-blur"
        style={{ color: st.ink }}
      >
        {recipe.cuisine || st.label}
      </span>
    </div>
  )
}

export interface RecipeCardProps {
  recipe: Recipe
  matchScore?: number // 0–100 (Phase 2 ML)
  explore?: boolean // Bandit-Exploration: "Mal was Neues"
  onClick?: () => void
  index?: number
}

export function RecipeCard({ recipe, matchScore, explore, onClick, index = 0 }: RecipeCardProps) {
  const missing = recipe.ingredients.filter((i) => !i.inPantry && !i.isStaple).length
  const total = recipe.ingredients.filter((i) => !i.isStaple).length
  return (
    <article
      onClick={onClick}
      className="tap animate-rise cursor-pointer overflow-hidden rounded-card border border-line bg-card shadow-card"
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <div className="relative">
        <RecipeHero recipe={recipe} />
        {explore && (
          <div className="absolute bottom-3 left-3 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-bold text-[#1C1917] backdrop-blur">
            Mal was Neues
          </div>
        )}
        {matchScore != null && (
          <div className="absolute top-3 right-3 flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[12px] font-bold text-white backdrop-blur">
            <Sparkles className="size-3.5" />
            <span className="num">{Math.round(matchScore)} %</span>
          </div>
        )}
      </div>
      <div className="p-4">
        <h3 className="text-[18px] leading-snug font-bold">{recipe.title}</h3>
        {recipe.subtitle && <p className="mt-0.5 line-clamp-1 text-[13px] text-ink-3">{recipe.subtitle}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-ink-2">
          <span className="flex items-center gap-1.5">
            <Clock className="size-4 text-ink-3" />
            <span className="num font-semibold">{recipe.timeMinutes} min</span>
          </span>
          <span
            className={cx('flex items-center gap-1.5 font-semibold', missing === 0 ? 'text-sage' : 'text-amber')}
          >
            {missing === 0 ? <Check className="size-4" /> : <ShoppingBasket className="size-4" />}
            {missing === 0 ? `${total}/${total} da` : `${missing} fehl${missing === 1 ? 't' : 'en'}`}
          </span>
          {recipe.pricePerPortion != null && (
            <span className="flex items-center gap-1">
              <Euro className="size-3.5 text-ink-3" />
              <span className="num font-semibold">{recipe.pricePerPortion.toFixed(2).replace('.', ',')}</span>
              <span className="text-ink-3">/Port.</span>
            </span>
          )}
          <span className="text-ink-3">
            {recipe.dishes} {recipe.dishes === 1 ? 'Topf' : 'Töpfe'}
          </span>
        </div>
        {recipe.macrosPerPortion && <MacroMini m={recipe.macrosPerPortion} className="mt-3" />}
      </div>
    </article>
  )
}
