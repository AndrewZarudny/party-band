// Starred sounds in the sample browser ('gig-sound-favs', follows the account): shown first, and on their own
// under ★ Favorites.
import { useSyncExternalStore } from 'react'

const KEY = 'gig-sound-favs'

function load(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

let favs = load()
const ls = new Set<() => void>()

export function toggleFav(id: string) {
  favs = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id]
  try {
    localStorage.setItem(KEY, JSON.stringify(favs))
  } catch {
    /* storage unavailable */
  }
  ls.forEach((l) => l())
}

export const useSoundFavs = () =>
  useSyncExternalStore(
    (f) => {
      ls.add(f)
      return () => ls.delete(f)
    },
    () => favs,
  )
