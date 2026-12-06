import {
  authorizeWriteRequest,
  jsonResponse,
  corsOptionsResponse
} from '../_middleware.js'

const MAX_REORDER_IDS = 500

/**
 * 持久化网站排序权重到 D1
 * - 管理员模式：直接更新 websites.sort_order（全局生效）
 * - 普通用户：更新自有卡片 websites.sort_order，公共底座卡片写入 user_website_overrides.custom_sort_order
 */
export async function onRequest(context) {
  const { request, env } = context

  if (request.method === 'OPTIONS') {
    return corsOptionsResponse(['POST', 'OPTIONS'])
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const auth = await authorizeWriteRequest(request, env, {
    allowUser: true,
    allowAdmin: true,
    rateLimitAction: 'admin'
  })
  if (!auth.authorized) {
    return auth.response
  }

  const { isAdmin, currentUser } = auth

  let body = {}
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ error: '请求体 JSON 格式错误' }, 400)
  }

  if (!Array.isArray(body.orderedIds)) {
    return jsonResponse({ error: '缺少必填字段: orderedIds (数组)' }, 400)
  }

  const orderedIds = body.orderedIds
    .map(id => Number(id))
    .filter(id => Number.isInteger(id) && id > 0)

  if (orderedIds.length === 0) {
    return jsonResponse({ success: true, updated: 0, persistedToDb: true })
  }

  if (orderedIds.length > MAX_REORDER_IDS) {
    return jsonResponse({ error: `单次最多排序 ${MAX_REORDER_IDS} 条记录` }, 400)
  }

  try {
    // 校验 sort_order 列是否已迁移
    try {
      await env.DB.prepare('SELECT sort_order FROM websites LIMIT 1').first()
    } catch (schemaErr) {
      if (String(schemaErr.message || '').includes('no such column')) {
        return jsonResponse({
          success: true,
          updated: 0,
          persistedToDb: false,
          message: '已保存本地排序（待执行数据库排序迁移）'
        })
      }
      throw schemaErr
    }

    if (isAdmin) {
      const stmt = env.DB.prepare(
        "UPDATE websites SET sort_order = ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
      )
      const batchSize = 50
      let updated = 0
      for (let i = 0; i < orderedIds.length; i += batchSize) {
        const slice = orderedIds.slice(i, i + batchSize)
        const stmts = slice.map((id, idx) => stmt.bind(i + idx + 1, id))
        await env.DB.batch(stmts)
        updated += slice.length
      }
      return jsonResponse({
        success: true,
        updated,
        persistedToDb: true,
        message: '全局排序已保存到数据库'
      })
    }

    // 普通用户：查询目标卡片归属权与公开状态，严格防 IDOR
    const ownedMap = new Map()
    const chunkSize = 100
    for (let i = 0; i < orderedIds.length; i += chunkSize) {
      const chunk = orderedIds.slice(i, i + chunkSize)
      const placeholders = chunk.map(() => '?').join(',')
      const rowsRes = await env.DB.prepare(
        `SELECT id, user_id, is_public, category FROM websites WHERE id IN (${placeholders})`
      ).bind(...chunk).all()
      for (const row of rowsRes.results || []) {
        ownedMap.set(row.id, row)
      }
    }

    const ownStmt = env.DB.prepare(
      "UPDATE websites SET sort_order = ?, updated_at = datetime('now', 'localtime') WHERE id = ? AND user_id = ?"
    )
    const overrideStmt = env.DB.prepare(`
      INSERT INTO user_website_overrides (user_id, website_id, custom_sort_order, is_hidden, updated_at)
      VALUES (?, ?, ?, 0, datetime('now', 'localtime'))
      ON CONFLICT(user_id, website_id) DO UPDATE SET
        custom_sort_order = excluded.custom_sort_order,
        updated_at = datetime('now', 'localtime')
    `)

    const stmts = []
    orderedIds.forEach((id, index) => {
      const row = ownedMap.get(id)
      if (!row) return
      const orderVal = index + 1
      if (row.user_id === currentUser.id) {
        stmts.push(ownStmt.bind(orderVal, id, currentUser.id))
      } else if (row.is_public === 1 && row.category !== '私密' && row.category !== '我的服务') {
        stmts.push(overrideStmt.bind(currentUser.id, id, orderVal))
      }
      // 他人私有卡片直接跳过，不暴露、不修改
    })

    const batchSize = 50
    for (let i = 0; i < stmts.length; i += batchSize) {
      await env.DB.batch(stmts.slice(i, i + batchSize))
    }

    return jsonResponse({
      success: true,
      updated: stmts.length,
      persistedToDb: true,
      message: '个人排序已保存到数据库'
    })
  } catch (error) {
    console.error('保存排序失败:', error)
    return jsonResponse({
      error: '保存排序失败',
      message: error.message
    }, 500)
  }
}

