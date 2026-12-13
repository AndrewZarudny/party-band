// Keeps the screen on while the Gig tab is open: a dark screen in the middle of a set hides the looper and
// can't be read from a distance. Chrome drops the lock when the window is hidden, so it is taken again when
// the page becomes visible.
import { useEffect } from 'react'

export function useScreenAwake(on: boolean) {
  useEffect(() => {
    if (!on || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let live = true
    const take = () => {
      if (!live || document.visibilityState !== 'visible' || (lock && !lock.released)) return
      navigator.wakeLock
        .request('screen')
        .then((l) => {
          if (live) lock = l
          else void l.release()
        })
        .catch(() => undefined)
    }
    take()
    document.addEventListener('visibilitychange', take)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', take)
      void lock?.release().catch(() => undefined)
    }
  }, [on])
}
