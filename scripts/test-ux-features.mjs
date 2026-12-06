import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { onRequest as registerHandler } from '../functions/api/auth/register.js'
import { onRequest as addWebsiteHandler } from '../functions/api/websites/add.js'
import { onRequest as readWebsitesHandler } from '../functions/api/websites/read.js'
import { onRequest as reorderHandler } from '../functions/api/websites/reorder.js'
import { onRequest as batchActionHandler } from '../functions/api/websites/batch-action.js'
import {
  parseCategoryPath,
  buildCategoryTree,
  buildBackupPayload,
  parseBackupImport
} from '../src/utils/categories.js'
import {
  THEME_PRESETS,
  FLAT_THEME_PRESETS,
  GLASS_THEME_PRESETS,
  THEME_PRESET_MAP,
  hexToRgbSpace,
  hexToRgba
} from '../src/utils/themePresets.js'

function createD1Mock(schemaSql) {
  const db = new DatabaseSync(':memory:')
  db.exec(schemaSql)

  function bindArgs(args) {
    return args.map(v => (v === undefined ? null : v))
  }

  return {
    _raw: db,
    prepare(sql) {
      let bound = []
      const api = {
        bind(...args) {
          bound = bindArgs(args)
          return api
        },
        async first() {
          const row = db.prepare(sql).get(...bound)
          return row === undefined ? null : row
        },
        async all() {
          const results = db.prepare(sql).all(...bound)
          return { success: true, results }
        },
        async run() {
          const info = db.prepare(sql).run(...bound)
          return {
            success: true,
            meta: {
              changes: info.changes,
              last_row_id: Number(info.lastInsertRowid || 0)
            }
          }
        },
        _execRaw() {
          return db.prepare(sql).run(...bound)
        }
      }
      return api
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

async function runTests() {
  const schemaSql = fs.readFileSync(path.resolve('schema.sql'), 'utf8')
  const DB = createD1Mock(schemaSql)
  const env = {
    DB,
    ADMIN_PASSWORD: 'admin-ux-secret-password'
  }

  let passed = 0
  const test = async (name, fn) => {
    await fn()
    passed++
    console.log(`PASS: ${name}`)
  }

  // 注册两个测试用户
  const regA = await registerHandler({
    request: new Request('https://nav.example.com/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ux_alice', password: 'password123' })
    }),
    env
  })
  const tokenA = (await regA.json()).token

  const regB = await registerHandler({
    request: new Request('https://nav.example.com/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ux_bob', password: 'password123' })
    }),
    env
  })
  const tokenB = (await regB.json()).token

  // 添加测试卡片：2个公共底座 + 1个Alice私有 + 1个Bob私有
  const add = async (headers, payload) => {
    const res = await addWebsiteHandler({
      request: new Request('https://nav.example.com/api/websites/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(payload)
      }),
      env
    })
    return (await res.json()).id
  }

  const pub1 = await add({ Authorization: `Bearer ${env.ADMIN_PASSWORD}` }, {
    name: 'Alpha',
    url: 'https://alpha.example',
    category: '开发/工具',
    isPublic: true
  })
  const pub2 = await add({ Authorization: `Bearer ${env.ADMIN_PASSWORD}` }, {
    name: 'Beta',
    url: 'https://beta.example',
    category: '开发/工具',
    isPublic: true
  })
  const alicePriv = await add({ Authorization: `Bearer ${tokenA}` }, {
    name: 'Alice Secret Tool',
    url: 'https://alice-tool.example',
    category: '开发/工具'
  })
  const bobPriv = await add({ Authorization: `Bearer ${tokenB}` }, {
    name: 'Bob Secret Tool',
    url: 'https://bob-tool.example',
    category: '开发/工具'
  })

  await test('reorder.js rejects unauthenticated request with 401', async () => {
    const res = await reorderHandler({
      request: new Request('https://nav.example.com/api/websites/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds: [pub2, pub1] })
      }),
      env
    })
    assert.equal(res.status, 401)
  })

  await test('reorder.js updates global sort_order for admin and read.js reflects new order', async () => {
    const res = await reorderHandler({
      request: new Request('https://nav.example.com/api/websites/reorder', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.ADMIN_PASSWORD}`
        },
        body: JSON.stringify({ orderedIds: [pub2, pub1] })
      }),
      env
    })
    assert.equal(res.status, 200)
    const data = await res.json()
    assert.equal(data.persistedToDb, true)
    assert.equal(data.updated, 2)

    const guestRead = await readWebsitesHandler({
      request: new Request('https://nav.example.com/api/websites/read'),
      env
    })
    const guestItems = (await guestRead.json()).navItems.find(c => c.category === '开发/工具').items
    assert.deepEqual(guestItems.map(i => i.name), ['Beta', 'Alpha'])
  })

  await test('reorder.js saves personal custom_sort_order for user without mutating guest order or others private cards', async () => {
    // Alice 将 pub1 排在 pub2 前面，并尝试夹带 bobPriv
    const res = await reorderHandler({
      request: new Request('https://nav.example.com/api/websites/reorder', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenA}`
        },
        body: JSON.stringify({ orderedIds: [pub1, pub2, alicePriv, bobPriv] })
      }),
      env
    })
    assert.equal(res.status, 200)
    const data = await res.json()
    // 只有 pub1, pub2, alicePriv 被处理，bobPriv 被跳过
    assert.equal(data.updated, 3)

    // Alice 看到的是 [Alpha, Beta, Alice Secret Tool]
    const aliceRead = await readWebsitesHandler({
      request: new Request('https://nav.example.com/api/websites/read', {
        headers: { Authorization: `Bearer ${tokenA}` }
      }),
      env
    })
    const aliceItems = (await aliceRead.json()).navItems.find(c => c.category === '开发/工具').items
    assert.deepEqual(aliceItems.map(i => i.name), ['Alpha', 'Beta', 'Alice Secret Tool'])

    // 访客仍然保持管理员排序 [Beta, Alpha]
    const guestRead = await readWebsitesHandler({
      request: new Request('https://nav.example.com/api/websites/read'),
      env
    })
    const guestItems = (await guestRead.json()).navItems.find(c => c.category === '开发/工具').items
    assert.deepEqual(guestItems.map(i => i.name), ['Beta', 'Alpha'])
  })

  await test('batch-action.js requires auth and protects against cross-user IDOR', async () => {
    const unauthRes = await batchActionHandler({
      request: new Request('https://nav.example.com/api/websites/batch-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', ids: [alicePriv] })
      }),
      env
    })
    assert.equal(unauthRes.status, 401)

    // Bob 尝试批量删除 Alice 的私有卡片 -> 0 影响
    const bobAttack = await batchActionHandler({
      request: new Request('https://nav.example.com/api/websites/batch-action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenB}`
        },
        body: JSON.stringify({ action: 'delete', ids: [alicePriv] })
      }),
      env
    })
    assert.equal(bobAttack.status, 200)
    assert.equal((await bobAttack.json()).affected, 0)

    // Bob 无权批量设置公开/私密 -> 403
    const bobVis = await batchActionHandler({
      request: new Request('https://nav.example.com/api/websites/batch-action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenB}`
        },
        body: JSON.stringify({ action: 'set_visibility', ids: [bobPriv], isPublic: true })
      }),
      env
    })
    assert.equal(bobVis.status, 403)
  })

  await test('batch-action.js executes move, set_visibility, and delete properly', async () => {
    // 管理员把 pub1 批量设为私密并移动到 "运维/监控"
    const visRes = await batchActionHandler({
      request: new Request('https://nav.example.com/api/websites/batch-action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.ADMIN_PASSWORD}`
        },
        body: JSON.stringify({ action: 'set_visibility', ids: [pub1], isPublic: false })
      }),
      env
    })
    assert.equal(visRes.status, 200)
    assert.equal((await visRes.json()).affected, 1)

    const moveRes = await batchActionHandler({
      request: new Request('https://nav.example.com/api/websites/batch-action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.ADMIN_PASSWORD}`
        },
        body: JSON.stringify({ action: 'move', ids: [pub1], targetCategory: '运维/监控' })
      }),
      env
    })
    assert.equal(moveRes.status, 200)
    assert.equal((await moveRes.json()).affected, 1)

    // 访客不再看到 pub1（已设为私密）
    const guestRead = await readWebsitesHandler({
      request: new Request('https://nav.example.com/api/websites/read'),
      env
    })
    const guestNames = (await guestRead.json()).navItems.flatMap(c => c.items.map(i => i.name))
    assert.ok(!guestNames.includes('Alpha'))
    assert.ok(guestNames.includes('Beta'))

    // Alice 批量删除自己的私有卡片
    const delRes = await batchActionHandler({
      request: new Request('https://nav.example.com/api/websites/batch-action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenA}`
        },
        body: JSON.stringify({ action: 'delete', ids: [alicePriv] })
      }),
      env
    })
    assert.equal(delRes.status, 200)
    assert.equal((await delRes.json()).affected, 1)
  })

  await test('categories.js parses two-level paths, builds category tree, and handles Nav-Website & Sun-Panel backups', async () => {
    assert.deepEqual(parseCategoryPath('开发/文档'), { full: '开发/文档', group: '开发', sub: '文档', hasSub: true })
    assert.deepEqual(parseCategoryPath('常用工具'), { full: '常用工具', group: '常用工具', sub: null, hasSub: false })

    const tree = buildCategoryTree([
      { category: '开发/文档', isPublic: true, items: [{ id: 1, name: 'MDN', url: 'https://developer.mozilla.org' }] },
      { category: '开发/工具', isPublic: true, items: [{ id: 2, name: 'GitHub', url: 'https://github.com' }] },
      { category: '资源', isPublic: true, items: [{ id: 3, name: 'Linux.do', url: 'https://linux.do' }, { id: 4, name: 'V2EX', url: 'https://v2ex.com' }] },
      { category: '资源/常用', isPublic: false, items: [{ id: 5, name: 'Cloudflare', url: 'https://dash.cloudflare.com' }] },
      { category: '娱乐', isPublic: true, items: [{ id: 6, name: 'Bilibili', url: 'https://bilibili.com' }] }
    ])
    assert.equal(tree.length, 3)

    // 纯子分类分组（无直接根分类）
    assert.equal(tree[0].group, '开发')
    assert.equal(tree[0].hasChildren, true)
    assert.equal(tree[0].rootCategory, null)
    assert.equal(tree[0].subCategories.length, 2)
    assert.equal(tree[0].totalCount, 2)
    assert.equal(tree[0].isAllPrivate, false)

    // 混合分组：同时存在 "资源" 与 "资源/常用"，子分类列表中绝不重复 "资源"
    assert.equal(tree[1].group, '资源')
    assert.equal(tree[1].hasChildren, true)
    assert.equal(tree[1].rootCategory?.category, '资源')
    assert.equal(tree[1].rootCategory?.items.length, 2)
    assert.deepEqual(tree[1].subCategories.map(c => c.category), ['资源/常用'])
    assert.equal(tree[1].totalCount, 3)
    assert.equal(tree[1].isAllPrivate, false)

    // 扁平无子分类
    assert.equal(tree[2].group, '娱乐')
    assert.equal(tree[2].hasChildren, false)
    assert.equal(tree[2].rootCategory?.category, '娱乐')
    assert.equal(tree[2].subCategories.length, 0)
    assert.equal(tree[2].totalCount, 1)

    // 标准备份导出 & 解析
    const payload = buildBackupPayload(
      [{ category: '开发/工具', isPublic: true, items: [{ name: 'GitHub', url: 'https://github.com', desc: 'Code' }] }],
      ['开发/工具'],
      { layout: 'sidebar', cardDensity: 'compact' }
    )
    const parsedStd = parseBackupImport(JSON.stringify(payload))
    assert.equal(parsedStd.formatLabel, 'Nav-Website 备份')
    assert.equal(parsedStd.websites.length, 1)
    assert.equal(parsedStd.preferences.layout, 'sidebar')

    // Sun-Panel 格式解析 & XSS 链接过滤
    const sunPanelJson = JSON.stringify({
      groups: [
        {
          title: '自托管服务',
          children: [
            { title: 'Portainer', url: 'https://portainer.example', lanUrl: 'http://192.168.1.10:9000', description: 'Docker UI' },
            { title: 'BadXSS', url: 'javascript:alert(1)' }
          ]
        }
      ]
    })
    const parsedSun = parseBackupImport(sunPanelJson)
    assert.equal(parsedSun.formatLabel, 'Sun-Panel 备份')
    assert.equal(parsedSun.websites.length, 1)
    assert.equal(parsedSun.websites[0].category, '自托管服务')
    assert.equal(parsedSun.websites[0].lanUrl, 'http://192.168.1.10:9000')
  })

  await test('themePresets.js exports 22 curated themes (9 flat Morandi + 13 glass gradient) with valid colors', async () => {
    assert.equal(THEME_PRESETS.length, 22)
    assert.equal(FLAT_THEME_PRESETS.length, 9)
    assert.equal(GLASS_THEME_PRESETS.length, 13)
    assert.equal(Object.keys(THEME_PRESET_MAP).length, 22)

    const hexRe = /^#[0-9a-f]{6}$/i
    for (const p of THEME_PRESETS) {
      assert.ok(p.id && p.label && p.description)
      assert.ok(p.light?.value && p.dark?.value)
      assert.match(p.accentColor, hexRe)
      assert.match(p.darkAccentColor, hexRe)
      assert.match(p.cardBackgroundColor, hexRe)
      assert.match(p.darkCardBackgroundColor, hexRe)
    }

    assert.equal(hexToRgbSpace('#3b82f6'), '59 130 246')
    assert.equal(hexToRgba('#0f172a', 0.5), 'rgba(15, 23, 42, 0.5)')
  })

  console.log(`\nAll ${passed} UX & feature tests passed!`)
}

runTests().catch(err => {
  console.error('UX test failed:', err)
  process.exit(1)
})

