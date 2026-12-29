// What other devices and other websites must not get from the local server.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { AddressInfo } from 'node:net'
import { createServer } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { PRIVATE_FILES, fromOtherSite } from '../guard'

describe('requests from other websites', () => {
  const host = 'localhost:5173'
  it("lets the app's own requests, tools without an Origin and typed addresses through", () => {
    expect(fromOtherSite({ host, origin: 'http://localhost:5173', 'sec-fetch-site': 'same-origin' })).toBe(false)
    expect(fromOtherSite({ host })).toBe(false)
    expect(fromOtherSite({ host, 'sec-fetch-site': 'none' })).toBe(false)
    expect(fromOtherSite({ host: '192.168.1.4:5173', origin: 'http://192.168.1.4:5173' })).toBe(false)
  })
  it('stops other sites, other local ports and hidden origins', () => {
    expect(fromOtherSite({ host, origin: 'https://evil.example' })).toBe(true)
    expect(fromOtherSite({ host, origin: 'http://localhost:3000' })).toBe(true)
    expect(fromOtherSite({ host, origin: 'null' })).toBe(true)
    expect(fromOtherSite({ host, 'sec-fetch-site': 'cross-site' })).toBe(true)
    expect(fromOtherSite({ host, 'sec-fetch-site': 'same-site' })).toBe(true)
  })
})

describe('private files on the dev server', () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fretwise-guard-')))
  const secret = 'keep-this-private'
  const files = ['.env.local', '.cache/accounts.json', '.cache/accounts/x/index.prev.json', '.backups/progress.json', 'logs/client.log', 'songs/tab.gp5', 'fretwise-account.tgz', 'fretwise-account-20261229.tgz', 'server.pem']
  let base = ''
  let close = async () => {}
  beforeAll(async () => {
    for (const f of [...files, 'open.txt']) {
      fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true })
      fs.writeFileSync(path.join(root, f), secret)
    }
    const server = await createServer({ root, configFile: false, logLevel: 'silent', server: { port: 0, host: '127.0.0.1', watch: null, fs: { deny: PRIVATE_FILES } } })
    await server.listen()
    base = `http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}`
    close = () => server.close()
  })
  afterAll(async () => {
    await close()
    fs.rmSync(root, { recursive: true, force: true })
  })
  it('serves an ordinary file, so the refusals below mean something', async () => {
    expect(await (await fetch(`${base}/open.txt`)).text()).toContain(secret)
  })
  it.each(files)('never sends %s', async (f) => {
    for (const url of [`/${f}`, `/${f}?raw`, `/${f}?url`, `/${f}?import&raw`, `/@fs${root}/${f}`, `/@fs${root}/${f}?raw`, `/@fs${root}/${f}?import&raw`]) {
      const text = await (await fetch(base + url)).text()
      expect(text, url).not.toContain(secret)
    }
  })
})
