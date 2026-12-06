import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { onRequest as registerHandler } from '../functions/api/auth/register.js'
import { onRequest as loginHandler } from '../functions/api/auth/login.js'
import { onRequest as meHandler } from '../functions/api/auth/me.js'
import { onRequest as logoutHandler } from '../functions/api/auth/logout.js'
import { onRequest as readWebsitesHandler } from '../functions/api/websites/read.js'
import { onRequest as addWebsiteHandler } from '../functions/api/websites/add.js'
import { onRequest as updateWebsiteHandler } from '../functions/api/websites/update.js'
import { onRequest as deleteWebsiteHandler } from '../functions/api/websites/delete.js'
import { onRequest as batchImportHandler } from '../functions/api/websites/batch-import.js'
import { onRequest as autofillIconsHandler } from '../functions/api/websites/autofill-icons.js'
import { onRequest as seedHandler } from '../functions/api/websites/seed.js'
import { onRequest as createCategoryHandler } from '../functions/api/categories/create.js'
import { onRequest as iconHandler } from '../functions/api/icon.js'
import { onRequest as imgHandler } from '../functions/api/img/[[path]].js'
import { onRequest as uploadImageHandler } from '../functions/api/upload/image.js'
import { onRequest as debugEnvHandler } from '../functions/api/debug/env.js'
import { onRequest as debugCleanupHandler } from '../functions/api/debug/cleanup.js'
import { onRequest as debugClearHandler } from '../functions/api/debug/clear.js'
import { onRequest as migrateSecurityHandler } from '../functions/api/_migrate-security.js'

// ============================================================================
// Mock Cloudflare D1 / KV / R2 基础设施（基于真实 node:sqlite 执行真实 SQL）
// ============================================================================

function createD1Mock(schemaSql) {
  const db = new DatabaseSync(':memory:')
  db.exec(schemaSql)

  function normalizeSql(sql) {
    // D1 的 datetime("now", "localtime") 与 SQLite 一致，直接执行即可
    return sql
  }

  function bindArgs(args) {
    return args.map(v => (v === undefined ? null : v))
  }

  return {
    _raw: db,
    exec(sql) {
      db.exec(sql)
      return { count: 0, duration: 0 }
    },
    prepare(sql) {
      const normalized = normalizeSql(sql)
      let bound = []
      const stmtApi = {
        bind(...args) {
          bound = bindArgs(args)
          return stmtApi
        },
        async first() {
          const stmt = db.prepare(normalized)
          const row = stmt.get(...bound)
          return row === undefined ? null : row
        },
        async all() {
          const stmt = db.prepare(normalized)
          const results = stmt.all(...bound)
          return { success: true, results }
        },
        async run() {
          const stmt = db.prepare(normalized)
          const info = stmt.run(...bound)
          return {
            success: true,
            meta: {
              changes: info.changes,
              last_row_id: Number(info.lastInsertRowid || 0)
            }
          }
        },
        _execRaw() {
          const stmt = db.prepare(normalized)
          return stmt.run(...bound)
        }
      }
      return stmtApi
    },
    async batch(statements) {
      db.exec('BEGIN')
      try {
        const out = []
        for (const s of statements) {
          const info = s._execRaw()
          out.push({
            success: true,
            meta: {
              changes: info.changes,
              last_row_id: Number(info.lastInsertRowid || 0)
            }
          })
        }
        db.exec('COMMIT')
        return out
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
    }
  }
}

function createKvMock() {
  const map = new Map()
  return {
    async get(key, type) {
      const val = map.get(key) ?? null
      if (val === null) return null
      if (type === 'json') return JSON.parse(val)
      return val
    },
    async put(key, value) {
      map.set(key, String(value))
    }
  }
}

function createR2Mock() {
  const store = new Map()
  return {
    async get(key) {
      const item = store.get(key)
      if (!item) return null
      return {
        body: item.body,
        httpEtag: item.etag,
        writeHttpMetadata(headers) {
          if (item.httpMetadata?.contentType) {
            headers.set('Content-Type', item.httpMetadata.contentType)
          }
        }
      }
    },
    async put(key, value, options = {}) {
      const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : new TextEncoder().encode(String(value))
      store.set(key, {
        body: bytes,
        etag: `"${key}"`,
        httpMetadata: options.httpMetadata || {},
        customMetadata: options.customMetadata || {}
      })
    }
  }
}

function extractCookiePair(setCookieHeader) {
  assert.ok(setCookieHeader, 'Expected Set-Cookie header')
  return setCookieHeader.split(';')[0]
}

async function runTests() {
  const schemaSql = fs.readFileSync(path.resolve('schema.sql'), 'utf8')
  const DB = createD1Mock(schemaSql)
  const NAV_KV = createKvMock()
  const NAV_IMAGES = createR2Mock()

  const envNoAdmin = { DB, NAV_KV, NAV_IMAGES }
  const env = {
    DB,
    NAV_KV,
    NAV_IMAGES,
    ADMIN_PASSWORD: 'super-secret-admin-pw',
    SETUP_TOKEN: 'one-time-setup-token-123'
  }

  let passed = 0
  const test = async (name, fn) => {
    await fn()
    passed++
    console.log(`PASS: ${name}`)
  }

  // 1. null === null bypass fix on websites/add.js
  await test('add.js rejects anonymous request when ADMIN_PASSWORD is unset (null === null fixed)', async () => {
    const req = new Request('https://nav.example.com/api/websites/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Evil', url: 'https://evil.example', category: '常用' })
    })
    const res = await addWebsiteHandler({ request: req, env: envNoAdmin })
    assert.equal(res.status, 401)
  })

  // 2. batch-import & autofill-icons require auth
  await test('batch-import.js and autofill-icons.js reject unauthenticated requests with 401', async () => {
    const req1 = new Request('https://nav.example.com/api/websites/batch-import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ websites: [{ name: 'A', url: 'https://a.com', category: '常用' }] })
    })
    const res1 = await batchImportHandler({ request: req1, env })
    assert.equal(res1.status, 401)

    const req2 = new Request('https://nav.example.com/api/websites/autofill-icons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dryRun: true })
    })
    const res2 = await autofillIconsHandler({ request: req2, env })
    assert.equal(res2.status, 401)
  })

  // 3. Registration toggle + Register + Login HttpOnly Cookie + Me + Logout
  let userACookie = ''
  let userBCookie = ''
  let userBToken = ''

  await test('register.js respects ALLOW_REGISTRATION=false with 403', async () => {
    const req = new Request('https://nav.example.com/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'blocked_user', password: 'password123' })
    })
    const res = await registerHandler({
      request: req,
      env: { ...env, ALLOW_REGISTRATION: 'false' }
    })
    assert.equal(res.status, 403)
  })

  await test('login.js sets HttpOnly SameSite=Lax Cookie, me.js verifies via Cookie, logout.js revokes and clears Cookie', async () => {
    const regReqA = new Request('https://nav.example.com/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alice', password: 'alice-password' })
    })
    const regResA = await registerHandler({ request: regReqA, env })
    assert.equal(regResA.status, 200)

    const loginReqA = new Request('https://nav.example.com/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alice', password: 'alice-password' })
    })
    const loginResA = await loginHandler({ request: loginReqA, env })
    assert.equal(loginResA.status, 200)
    const setCookie = loginResA.headers.get('Set-Cookie')
    assert.ok(setCookie.includes('nav_session='))
    assert.ok(setCookie.includes('HttpOnly'))
    assert.ok(setCookie.includes('SameSite=Lax'))
    assert.ok(setCookie.includes('Secure'))
    userACookie = extractCookiePair(setCookie)

    // Verify auth/me using only Cookie
    const meRes = await meHandler({
      request: new Request('https://nav.example.com/api/auth/me', {
        headers: { Cookie: userACookie }
      }),
      env
    })
    const meData = await meRes.json()
    assert.equal(meData.authenticated, true)
    assert.equal(meData.username, 'alice')

    // Logout using Cookie -> revokes session and clears Cookie
    const logoutRes = await logoutHandler({
      request: new Request('https://nav.example.com/api/auth/logout', {
        method: 'POST',
        headers: { Cookie: userACookie }
      }),
      env
    })
    assert.equal(logoutRes.status, 200)
    const clearCookie = logoutRes.headers.get('Set-Cookie')
    assert.ok(clearCookie.includes('Max-Age=0'))

    // Old cookie must no longer authenticate
    const meAfterLogout = await meHandler({
      request: new Request('https://nav.example.com/api/auth/me', {
        headers: { Cookie: userACookie }
      }),
      env
    })
    assert.equal((await meAfterLogout.json()).authenticated, false)

    // Re-login Alice and register Bob for subsequent multi-tenant tests
    const reloginA = await loginHandler({
      request: new Request('https://nav.example.com/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'alice', password: 'alice-password' })
      }),
      env
    })
    userACookie = extractCookiePair(reloginA.headers.get('Set-Cookie'))

    const regResB = await registerHandler({
      request: new Request('https://nav.example.com/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'bob_user', password: 'bob-password' })
      }),
      env
    })
    assert.equal(regResB.status, 200)
    const regDataB = await regResB.json()
    userBToken = regDataB.token
    userBCookie = extractCookiePair(regResB.headers.get('Set-Cookie'))
  })

  // 4. Dangerous URL rejection (XSS prevention)
  await test('add.js rejects javascript: and unsafe URLs', async () => {
    const res = await addWebsiteHandler({
      request: new Request('https://nav.example.com/api/websites/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: userACookie },
        body: JSON.stringify({ name: 'XSS', url: 'javascript:alert(1)', category: '常用' })
      }),
      env
    })
    assert.equal(res.status, 400)
  })

  // 5. Fine-grained private links/categories + read isolation
  let alicePrivateId = 0
  let adminPrivateId = 0
  let publicSiteId = 0

  await test('websites/read.js hides private links, admin private links (user_id=NULL), and private categories from guests', async () => {
    // Admin creates a public website
    const pubRes = await addWebsiteHandler({
      request: new Request('https://nav.example.com/api/websites/add', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.ADMIN_PASSWORD}`
        },
        body: JSON.stringify({ name: 'Public Site', url: 'https://example.com', category: '常用', isPublic: true })
      }),
      env
    })
    assert.equal(pubRes.status, 200)
    publicSiteId = (await pubRes.json()).id

    // Admin creates a private website (user_id=NULL, is_public=0)
    const privAdminRes = await addWebsiteHandler({
      request: new Request('https://nav.example.com/api/websites/add', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.ADMIN_PASSWORD}`
        },
        body: JSON.stringify({ name: 'Admin Secret', url: 'https://secret-admin.example', category: '运维', isPublic: false })
      }),
      env
    })
    assert.equal(privAdminRes.status, 200)
    adminPrivateId = (await privAdminRes.json()).id

    // Admin creates a private category and puts a site inside it
    const catRes = await createCategoryHandler({
      request: new Request('https://nav.example.com/api/categories/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.ADMIN_PASSWORD}`
        },
        body: JSON.stringify({ name: '内部系统', isPublic: false })
      }),
      env
    })
    assert.equal(catRes.status, 200)

    const catSiteRes = await addWebsiteHandler({
      request: new Request('https://nav.example.com/api/websites/add', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.ADMIN_PASSWORD}`
        },
        body: JSON.stringify({ name: 'Internal Portal', url: 'https://portal.example', category: '内部系统' })
      }),
      env
    })
    assert.equal(catSiteRes.status, 200)
    assert.equal((await catSiteRes.json()).isPublic, false)

    // Alice creates a private website
    const aliceRes = await addWebsiteHandler({
      request: new Request('https://nav.example.com/api/websites/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: userACookie },
        body: JSON.stringify({ name: 'Alice Private Note', url: 'https://alice-secret.example', category: '常用' })
      }),
      env
    })
    assert.equal(aliceRes.status, 200)
    alicePrivateId = (await aliceRes.json()).id

    // Guest read
    const guestRead = await readWebsitesHandler({
      request: new Request('https://nav.example.com/api/websites/read'),
      env
    })
    const guestData = await guestRead.json()
    const guestNames = guestData.navItems.flatMap(c => c.items.map(i => i.name))
    assert.ok(guestNames.includes('Public Site'))
    assert.ok(!guestNames.includes('Admin Secret'))
    assert.ok(!guestNames.includes('Internal Portal'))
    assert.ok(!guestNames.includes('Alice Private Note'))

    // Bob read: sees Public Site, does NOT see Alice's private card or Admin's private card (Bob is 2nd user)
    const bobRead = await readWebsitesHandler({
      request: new Request('https://nav.example.com/api/websites/read', {
        headers: { Cookie: userBCookie }
      }),
      env
    })
    const bobNames = (await bobRead.json()).navItems.flatMap(c => c.items.map(i => i.name))
    assert.ok(bobNames.includes('Public Site'))
    assert.ok(!bobNames.includes('Alice Private Note'))
    assert.ok(!bobNames.includes('Admin Secret'))
  })

  // 6. Anti-IDOR on update & delete
  await test('update.js and delete.js block Bob from modifying, deleting, or probing Alice private card (404)', async () => {
    const updRes = await updateWebsiteHandler({
      request: new Request('https://nav.example.com/api/websites/update', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: userBCookie },
        body: JSON.stringify({ id: alicePrivateId, name: 'Hijacked', url: 'https://evil.example', category: '常用' })
      }),
      env
    })
    assert.equal(updRes.status, 404)

    const delRes = await deleteWebsiteHandler({
      request: new Request('https://nav.example.com/api/websites/delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Cookie: userBCookie },
        body: JSON.stringify({ id: alicePrivateId })
      }),
      env
    })
    assert.equal(delRes.status, 404)
    const delText = await delRes.text()
    assert.ok(!delText.includes('Alice Private Note'))
  })

  // 7. icon.js SSRF protection, private ID anti-enumeration, refresh auth, SVG sandbox headers
  await test('icon.js blocks SSRF hosts, hides private IDs identically to missing IDs, protects refresh=1, and sandboxes SVG', async () => {
    for (const host of ['127.0.0.1', '192.168.1.1', 'localhost', '[::1]', '169.254.169.254', '2130706433']) {
      const res = await iconHandler({
        request: new Request(`https://nav.example.com/api/icon?domain=${encodeURIComponent(host)}`),
        env
      })
      assert.equal(res.status, 200)
      assert.equal(res.headers.get('Content-Type'), 'image/svg+xml')
      assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff')
      assert.equal(res.headers.get('Content-Security-Policy'), "default-src 'none'; sandbox")
    }

    const missingRes = await iconHandler({
      request: new Request('https://nav.example.com/api/icon?id=999999'),
      env
    })
    const privRes = await iconHandler({
      request: new Request(`https://nav.example.com/api/icon?id=${alicePrivateId}`),
      env
    })
    assert.equal(privRes.status, missingRes.status)
    assert.equal(privRes.headers.get('Content-Type'), missingRes.headers.get('Content-Type'))
    assert.equal(privRes.headers.get('Content-Security-Policy'), missingRes.headers.get('Content-Security-Policy'))
    assert.equal(await privRes.text(), await missingRes.text())

    // Unauthenticated refresh=1 must return 401
    const refreshRes = await iconHandler({
      request: new Request(`https://nav.example.com/api/icon?id=${publicSiteId}&refresh=1`),
      env
    })
    assert.equal(refreshRes.status, 401)
  })

  // 8. upload/image.js & img/[[path]].js
  await test('upload/image.js rejects SVG uploads and img/[[path]].js blocks path traversal & sandboxes SVG', async () => {
    const fd = new FormData()
    fd.append('file', new Blob(['<svg onload="alert(1)"/>'], { type: 'image/svg+xml' }), 'evil.svg')
    const svgUploadRes = await uploadImageHandler({
      request: new Request('https://nav.example.com/api/upload/image', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.ADMIN_PASSWORD}` },
        body: fd
      }),
      env
    })
    assert.equal(svgUploadRes.status, 400)

    const travRes = await imgHandler({
      request: new Request('https://nav.example.com/api/img/../secret'),
      env,
      params: { path: ['..', 'secret'] }
    })
    assert.equal(travRes.status, 400)

    // Existing SVG in R2 gets sandboxed
    await NAV_IMAGES.put('2026/01/test.svg', '<svg></svg>', { httpMetadata: { contentType: 'image/svg+xml' } })
    const svgFetch = await imgHandler({
      request: new Request('https://nav.example.com/api/img/2026/01/test.svg'),
      env,
      params: { path: ['2026', '01', 'test.svg'] }
    })
    assert.equal(svgFetch.status, 200)
    assert.equal(svgFetch.headers.get('X-Content-Type-Options'), 'nosniff')
    assert.equal(svgFetch.headers.get('Content-Security-Policy'), "default-src 'none'; sandbox")
  })

  // 9. Maintenance / Debug / Migrate / Seed Fail-Closed & SETUP_TOKEN
  await test('debug/migrate/seed endpoints fail closed (503/401) and authorize via X-Setup-Token', async () => {
    const endpoints = [
      { fn: debugEnvHandler, method: 'GET', url: 'https://nav.example.com/api/debug/env' },
      { fn: debugCleanupHandler, method: 'POST', url: 'https://nav.example.com/api/debug/cleanup' },
      { fn: debugClearHandler, method: 'POST', url: 'https://nav.example.com/api/debug/clear' },
      { fn: migrateSecurityHandler, method: 'POST', url: 'https://nav.example.com/api/_migrate-security' },
      { fn: seedHandler, method: 'POST', url: 'https://nav.example.com/api/websites/seed' }
    ]

    for (const [idx, ep] of endpoints.entries()) {
      const noSecretRes = await ep.fn({
        request: new Request(ep.url, {
          method: ep.method,
          headers: { 'CF-Connecting-IP': `198.51.100.${idx + 1}` }
        }),
        env: envNoAdmin
      })
      assert.equal(noSecretRes.status, 503, `Expected 503 without secrets on ${ep.url}`)

      const unauthRes = await ep.fn({
        request: new Request(ep.url, {
          method: ep.method,
          headers: { 'CF-Connecting-IP': `198.51.100.${idx + 10}` }
        }),
        env
      })
      assert.equal(unauthRes.status, 401, `Expected 401 without token on ${ep.url}`)
    }

    const okEnvRes = await debugEnvHandler({
      request: new Request('https://nav.example.com/api/debug/env', {
        method: 'GET',
        headers: {
          'CF-Connecting-IP': '198.51.100.99',
          'X-Setup-Token': env.SETUP_TOKEN
        }
      }),
      env
    })
    assert.equal(okEnvRes.status, 200)
  })

  // 10. debug/cleanup.js scopes deduplication per user
  await test('debug/cleanup.js deduplicates per user without deleting other users bookmarks with same URL', async () => {
    await addWebsiteHandler({
      request: new Request('https://nav.example.com/api/websites/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userBToken}` },
        body: JSON.stringify({ name: 'Bob Shared URL', url: 'https://alice-secret.example', category: '常用' })
      }),
      env
    })

    const cleanRes = await debugCleanupHandler({
      request: new Request('https://nav.example.com/api/debug/cleanup', {
        method: 'POST',
        headers: {
          'CF-Connecting-IP': '198.51.100.100',
          'X-Setup-Token': env.SETUP_TOKEN
        }
      }),
      env
    })
    assert.equal(cleanRes.status, 200)
    const cleanData = await cleanRes.json()
    assert.equal(cleanData.deletedCount, 0)
  })

  console.log(`\nAll ${passed} security regression tests passed!`)
}

runTests().catch(err => {
  console.error('Security test failed:', err)
  process.exit(1)
})
