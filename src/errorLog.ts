// The last few app errors, kept in localStorage 'fretwise-errors' (this browser only) for finding a cause later.

const KEY = 'fretwise-errors'
const KEEP = 20

export interface SavedError {
  at: string
  where: string
  message: string
  stack?: string
}

export function saveError(where: string, err: unknown, stack?: string) {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedError[]
    const e = err instanceof Error ? err : new Error(String(err))
    list.push({ at: new Date().toISOString(), where, message: e.message, stack: (stack ?? e.stack ?? '').slice(0, 4000) })
    localStorage.setItem(KEY, JSON.stringify(list.slice(-KEEP)))
  } catch {
    /* storage full or unavailable: the console still has it */
  }
}

/** Errors that escape React (event handlers, timers, promises) are logged too, without touching the screen. */
export function installErrorLog() {
  window.addEventListener('error', (ev) => saveError('window', ev.error ?? ev.message))
  window.addEventListener('unhandledrejection', (ev) => saveError('promise', ev.reason))
}
