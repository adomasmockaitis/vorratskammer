import { NavLink, useLocation } from 'react-router-dom'
import { Sun, ChefHat, Package, Sparkles, User } from 'lucide-react'
import { cx } from '../ui/kit'

const TABS = [
  { to: '/', label: 'Heute', icon: Sun },
  { to: '/kochen', label: 'Kochen', icon: ChefHat },
  { to: '/vorrat', label: 'Vorrat', icon: Package },
  { to: '/geschmack', label: 'Geschmack', icon: Sparkles },
  { to: '/profil', label: 'Profil', icon: User },
]

export function BottomNav() {
  const { pathname } = useLocation()
  if (pathname.startsWith('/kochen/modus') || pathname.startsWith('/swipe')) return null
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/85 backdrop-blur-xl pb-safe">
      <div className="mx-auto flex max-w-xl">
        {TABS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cx('tap flex flex-1 flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-semibold', isActive ? 'text-terra' : 'text-ink-3')
            }
          >
            {({ isActive }) => (
              <>
                <Icon className="size-[22px]" strokeWidth={isActive ? 2.4 : 1.8} />
                {label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
