// Browser storage can be blocked; these are only small display preferences.
export function readSetting(key: string): string | null {
  try { return localStorage.getItem(`studytrace:${key}`) } catch { return null }
}
export function saveSetting(key: string, value: string) {
  try { localStorage.setItem(`studytrace:${key}`, value) } catch { /* ignore */ }
}
