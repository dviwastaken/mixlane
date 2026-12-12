/** Per-launch token the server puts in index.html; every API and media request needs it. */
export const token = (): string =>
  document.querySelector<HTMLMetaElement>('meta[name="mixlane-token"]')?.content ?? ''

export async function getState() {
  const res = await fetch('/api/state', { headers: { 'x-mixlane-token': token() } })
  if (!res.ok) throw new Error(`state ${res.status}`)
  return (await res.json()) as { version: string; platform: string; ffmpeg: { available: boolean; version: string | null } }
}
