// What the local server refuses: private files in the project folder, and requests other websites make.
import type { IncomingHttpHeaders } from 'node:http'

/**
 * Files the dev server never sends, to this Mac or to the Wi-Fi: keys, the accounts and their safety copies,
 * logs, and the player's own tab files. (Vite serves anything else in the project folder to every device on the network.)
 */
export const PRIVATE_FILES = [
  // Vite's own defaults: setting `deny` replaces them.
  '.env',
  '.env.*',
  '*.{crt,pem}',
  '**/.git/**',
  '**/.cache/**',
  '**/.backups/**',
  '**/.claude/**',
  '**/logs/**',
  '**/songs/**',
  '*.{log,tgz,key}',
]

/**
 * True for a request some other website open in the browser made. Such a page can send a plain POST to
 * localhost without asking, and would spend the player's AI plan or change a live session.
 */
export function fromOtherSite(h: IncomingHttpHeaders): boolean {
  if (h.origin !== undefined) {
    try {
      if (new URL(h.origin).host !== h.host) return true
    } catch {
      return true // "null" (a sandboxed page or a local file) or junk
    }
  }
  // Images, scripts and plain links carry no Origin, but browsers say where they come from.
  const site = h['sec-fetch-site']
  return site !== undefined && site !== 'same-origin' && site !== 'none'
}
