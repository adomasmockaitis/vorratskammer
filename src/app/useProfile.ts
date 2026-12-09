import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { UserProfile } from '../types'

export const DEFAULT_PROFILE: UserProfile = {
  id: 'me',
  onboardingDone: false,
  appliances: ['herd'],
  measuringTools: [],
  trackingEnabled: false,
  diet: [],
  dislikes: [],
  theme: 'system',
  showModelBadge: true,
  createdAt: Date.now(),
}

/** Live-Profil. `undefined` solange IndexedDB lädt. */
export function useProfile(): UserProfile | undefined {
  return useLiveQuery(async () => (await db.profile.get('me')) ?? { ...DEFAULT_PROFILE, createdAt: Date.now() }, [])
}

export async function updateProfile(patch: Partial<UserProfile>) {
  const cur = (await db.profile.get('me')) ?? { ...DEFAULT_PROFILE, createdAt: Date.now() }
  await db.profile.put({ ...cur, ...patch, id: 'me' })
}
