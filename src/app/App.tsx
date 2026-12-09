import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useProfile } from './useProfile'
import { useApplyTheme } from './theme'
import { BottomNav } from './BottomNav'
import { ModelBadge } from './ModelBadge'
import { ToastHost } from '../ui/kit'
import { getApiKey } from '../ai/apiKey'
import Onboarding from '../features/onboarding/Onboarding'
import TodayPage from '../features/today/TodayPage'
import CookPage from '../features/cook/CookPage'
import RecipeDetail from '../features/cook/RecipeDetail'
import CookMode from '../features/cook/CookMode'
import PantryPage from '../features/pantry/PantryPage'
import TastePage from '../features/taste/TastePage'
import ProfilePage from '../features/profile/ProfilePage'

export default function App() {
  const profile = useProfile()
  useApplyTheme(profile?.theme)

  if (!profile) return <div className="min-h-dvh bg-bg" />

  if (!profile.onboardingDone || !getApiKey()) {
    return (
      <>
        <Onboarding />
        <ToastHost />
      </>
    )
  }

  return (
    <HashRouter>
      <div className="min-h-dvh bg-bg">
        <Routes>
          <Route path="/" element={<TodayPage />} />
          <Route path="/kochen" element={<CookPage />} />
          <Route path="/kochen/rezept/:id" element={<RecipeDetail />} />
          <Route path="/kochen/modus/:id" element={<CookMode />} />
          <Route path="/vorrat" element={<PantryPage />} />
          <Route path="/geschmack" element={<TastePage />} />
          <Route path="/profil" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <BottomNav />
        {profile.showModelBadge && <ModelBadge />}
        <ToastHost />
      </div>
    </HashRouter>
  )
}
