// Sends this window's errors to the Fretwise server on this Mac (logs/client.log), so a problem in the player's
// own window (a worker that fails, a sample that won't decode) can be read later without their console open.
// Only to the host's own server, never anywhere else; batched every 2 s, at most 60 lines a minute.

type Line = { t: string; tag: string; msg: string }
let queue: Line[] = []
let sentThisMinute = 0
let minuteStart = Date.now()
let timer: number | null = null

function flush() {
  timer = null
  if (!queue.length) return
  const lines = queue
  queue = []
  void fetch('/api/client-log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lines }), keepalive: true }).catch(() => {})
}

/** Logs one line (tag: where it comes from, e.g. 'gig-fx'). */
export function report(tag: string, msg: unknown) {
  const now = Date.now()
  if (now - minuteStart > 60000) {
    minuteStart = now
    sentThisMinute = 0
  }
  if (++sentThisMinute > 60) return
  const text = msg instanceof Error ? `${msg.name}: ${msg.message}${msg.stack ? `\n${msg.stack.split('\n').slice(1, 4).join('\n')}` : ''}` : typeof msg === 'string' ? msg : JSON.stringify(msg)
  queue.push({ t: new Date(now).toISOString(), tag, msg: String(text).slice(0, 2000) })
  timer ??= window.setTimeout(flush, 2000)
}

let installed = false
/** Catches uncaught errors, rejected promises and console errors, and logs where the page is running. */
export function installClientLog() {
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener('error', (e) => report('error', e.error ?? `${e.message} at ${e.filename}:${e.lineno}`))
  window.addEventListener('unhandledrejection', (e) => report('rejection', e.reason ?? 'unknown'))
  const orig = console.error.bind(console)
  console.error = (...args: unknown[]) => {
    orig(...args)
    report('console', args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : typeof a === 'string' ? a : safe(a))).join(' '))
  }
  const mm = (q: string) => window.matchMedia?.(q).matches
  report('boot', {
    url: location.href,
    ua: navigator.userAgent,
    dpr: window.devicePixelRatio,
    reducedMotion: mm('(prefers-reduced-motion: reduce)'),
    offscreen: 'transferControlToOffscreen' in document.createElement('canvas'),
    visible: document.visibilityState,
    gigFx: safeGet('gig-fx'),
    gigTheme: safeGet('gig-theme')?.slice(0, 80),
  })
  // The last errors this browser saved (errorLog.ts), so problems from before this load show too.
  const saved = safeGet('fretwise-errors')
  if (saved && saved !== '[]') report('saved-errors', saved.slice(-4000))
}

function safeGet(k: string): string | null {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}

function safe(v: unknown): string {
  try {
    return JSON.stringify(v)
  } catch {
    return String(v)
  }
}
