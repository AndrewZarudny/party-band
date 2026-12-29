// The accounts API on the JSON files (no FRETWISE_DB_URL): the shared cases in accounts-suite.ts.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { accountsSuite, startApp, type App } from './accounts-suite'

accountsSuite('accounts on JSON files', {
  stored: async (app) => fs.readFileSync(path.join(app.dir, 'accounts.json'), 'utf8'),
})

describe('a damaged account file', () => {
  const start = async () => {
    const app = await startApp()
    const token = (await app.api('POST', 'signup', { body: { name: 'Player', password: 'secret-1' } })).json.token as string
    let t = Date.now() - 1000
    const put = async (v: string) => {
      const r = await app.api('PUT', 'kv', { token, body: { items: { 'lessons-prefs': { v, t: ++t } } } })
      expect(r.status).toBe(200)
    }
    const progress = async () => (await app.api('GET', 'changes?since=0', { token })).json
    return { app, token, put, progress }
  }
  const dirOf = (app: App) => path.join(app.dir, 'accounts', fs.readdirSync(path.join(app.dir, 'accounts'))[0])

  it('comes back from the version before, ahead of every rev a browser has seen', async () => {
    const { app, put, progress } = await start()
    try {
      await put('one')
      await put('two')
      const before = await progress()
      const dir = dirOf(app)
      fs.writeFileSync(path.join(dir, 'index.json'), '{"v":1,"kv":{"les')
      await app.restart()
      const after = await progress()
      expect(JSON.stringify(after.kv)).toContain('one')
      expect(after.rev).toBeGreaterThan(before.rev as number)
      expect(fs.readdirSync(dir).some((n) => n.startsWith('index.json.damaged-'))).toBe(true)
      await put('three')
      await app.restart()
      expect(JSON.stringify((await progress()).kv)).toContain('three')
    } finally {
      await app.close()
    }
  })

  it("falls back to a daily copy when the version before is damaged too, and keeps two weeks' worth", async () => {
    const { app, put, progress } = await start()
    try {
      await put('one')
      const dir = dirOf(app)
      const history = path.join(dir, 'history')
      fs.mkdirSync(history, { recursive: true })
      for (let d = 1; d <= 20; d++) fs.copyFileSync(path.join(dir, 'index.json'), path.join(history, `index-2020-01-${String(d).padStart(2, '0')}.json`))
      await put('two')
      expect(fs.readdirSync(history)).toHaveLength(14)
      for (const f of ['index.json', 'index.prev.json']) fs.writeFileSync(path.join(dir, f), '')
      await app.restart()
      expect(JSON.stringify((await progress()).kv)).toContain('one')
    } finally {
      await app.close()
    }
  })

  it('keeps the sign-ins when accounts.json is damaged', async () => {
    const { app, token } = await start()
    try {
      await app.api('POST', 'login', { body: { name: 'Player', password: 'secret-1' } })
      fs.writeFileSync(path.join(app.dir, 'accounts.json'), 'x')
      await app.restart()
      expect((await app.api('GET', 'changes?since=0', { token })).status).toBe(200)
    } finally {
      await app.close()
    }
  })
})
