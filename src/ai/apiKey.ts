const KEY = 'vk.geminiKey'

export function getApiKey(): string | null {
  return localStorage.getItem(KEY)
}
export function setApiKey(key: string) {
  localStorage.setItem(KEY, key.trim())
}
export function clearApiKey() {
  localStorage.removeItem(KEY)
}
