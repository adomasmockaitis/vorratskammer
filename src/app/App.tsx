import { Suspense, lazy, useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useProfile } from './useProfile'
import { useApplyTheme } from './theme'
import { BottomNav } from './BottomNav'
import { ModelBadge } from './ModelBadge'
import { ToastHost } from '../ui/kit'
import { getApiKey } from '../ai/apiKey'
import { backfillEmbeddings, processQueue } from '../ml/embeddings'
import { InstallBanner } from './InstallBanner'
import { DealImportNotice } from './DealImportNotice'
import Onboarding from '../features/onboarding/Onboarding'
import TodayPage from '../features/today/TodayPage'

// Seltener genutzte Screens werden erst bei Bedarf geladen (kleineres Start-Bundle)
const CookPage = lazy(() => import('../features/cook/CookPage'))
const RecipeDetail = lazy(() => import('../features/cook/RecipeDetail'))
const CookMode = lazy(() => import('../features/cook/CookMode'))
const PantryPage = lazy(() => import('../features/pantry/PantryPage'))
const TastePage = lazy(() => import('../features/taste/TastePage'))
const ProfilePage = lazy(() => import('../features/profile/ProfilePage'))
const SwipePage = lazy(() => import('../features/swipe/SwipePage'))

const Loading = () => <div className="min-h-dvh bg-bg" />

export default function App() {
  const profile = useProfile()
  useApplyTheme(profile?.theme)
  const ready = !!profile?.onboardingDone

  // Offene Embeddings beim Start still nachholen (und wenn das Netz zurückkommt)
  useEffect(() => {
    if (!ready) return
    const run = () => void backfillEmbeddings().then(() => processQueue())
    const t = setTimeout(run, 2500)
    // Speicher dauerhaft anfragen, damit der Browser die Daten nicht bei Platzmangel löscht
    void navigator.storage?.persist?.().catch(() => {})
    window.addEventListener('online', run)
    return () => {
      clearTimeout(t)
      window.removeEventListener('online', run)
    }
  }, [ready])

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
        <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<TodayPage />} />
          <Route path="/kochen" element={<CookPage />} />
          <Route path="/kochen/rezept/:id" element={<RecipeDetail />} />
          <Route path="/kochen/modus/:id" element={<CookMode />} />
          <Route path="/vorrat" element={<PantryPage />} />
          <Route path="/geschmack" element={<TastePage />} />
          <Route path="/profil" element={<ProfilePage />} />
          <Route path="/swipe" element={<SwipePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        <BottomNav />
        <InstallBanner />
        <DealImportNotice />
        {profile.showModelBadge && <ModelBadge />}
        <ToastHost />
      </div>
    </HashRouter>
  )
}
