import {
  authorizeWriteRequest,
  jsonResponse,
  corsOptionsResponse
} from '../_middleware.js'

const MAX_BATCH_ACTION_IDS = 200
const ALLOWED_ACTIONS = new Set(['move', 'delete', 'set_visibility'])

/**
 * 批量管理网站接口（移动分类 / 删除或隐藏 / 切换公开状态）
 * 严格遵循多租户与防 IDOR 原则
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

  const action = body.action
  if (!ALLOWED_ACTIONS.has(action)) {
    return jsonResponse({ error: '不支持的批量操作类型' }, 400)
  }

  if (!Array.isArray(body.ids) || body.ids.length === 0) {
    return jsonResponse({ error: '请选择至少一个网站' }, 400)
  }

  const ids = [...new Set(
    body.ids.map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0)
  )]
  if (ids.length === 0) {
    return jsonResponse({ error: '无效的网站 ID 列表' }, 400)
  }
  if (ids.length > MAX_BATCH_ACTION_IDS) {
    return jsonResponse({ error: `单次批量操作最多支持 ${MAX_BATCH_ACTION_IDS} 条` }, 400)
  }

  if (action === 'move' && (!body.targetCategory || !String(body.targetCategory).trim())) {
    return jsonResponse({ error: '批量移动需要指定 targetCategory' }, 400)
  }

  if (action === 'set_visibility' && !isAdmin) {
    return jsonResponse({ error: '仅站长底座模式支持批量修改公开/私密状态' }, 403)
  }

  const targetCategory = body.targetCategory ? String(body.targetCategory).trim() : ''

  try {
    // 批量查询目标卡片
    const existingRows = []
    const chunkSize = 100
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize)
      const placeholders = chunk.map(() => '?').join(',')
      const res = await env.DB.prepare(
        `SELECT id, user_id, is_public, category FROM websites WHERE id IN (${placeholders})`
      ).bind(...chunk).all()
      existingRows.push(...(res.results || []))
    }

    const stmts = []
    let affected = 0

    if (isAdmin) {
      if (action === 'move') {
        const isPrivateReserved = targetCategory === '私密' || targetCategory === '我的服务'
        const stmt = env.DB.prepare(
          isPrivateReserved
            ? "UPDATE websites SET category = ?, is_public = 0, updated_at = datetime('now', 'localtime') WHERE id = ?"
            : "UPDATE websites SET category = ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
        )
        for (const row of existingRows) {
          stmts.push(stmt.bind(targetCategory, row.id))
          affected++
        }
      } else if (action === 'delete') {
        const stmt = env.DB.prepare('DELETE FROM websites WHERE id = ?')
        for (const row of existingRows) {
          stmts.push(stmt.bind(row.id))
          affected++
        }
      } else if (action === 'set_visibility') {
        const requestedPublic = body.isPublic ? 1 : 0
        const stmt = env.DB.prepare(
          "UPDATE websites SET is_public = ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
        )
        for (const row of existingRows) {
          const nextPublic = (row.category === '私密' || row.category === '我的服务') ? 0 : requestedPublic
          stmts.push(stmt.bind(nextPublic, row.id))
          affected++
        }
      }
    } else {
      // 普通用户：只能操作自有卡片或公开公共底座卡片，严禁触碰他人私密卡片
      for (const row of existingRows) {
        const isOwn = row.user_id === currentUser.id
        const isAccessiblePublic = row.is_public === 1 && row.category !== '私密' && row.category !== '我的服务'
        if (!isOwn && !isAccessiblePublic) {
          continue
        }

        if (action === 'move') {
          if (isOwn) {
            stmts.push(
              env.DB.prepare(
                "UPDATE websites SET category = ?, updated_at = datetime('now', 'localtime') WHERE id = ? AND user_id = ?"
              ).bind(targetCategory, row.id, currentUser.id)
            )
          } else {
            stmts.push(
              env.DB.prepare(`
                INSERT INTO user_website_overrides (user_id, website_id, custom_category, is_hidden, updated_at)
                VALUES (?, ?, ?, 0, datetime('now', 'localtime'))
                ON CONFLICT(user_id, website_id) DO UPDATE SET
                  custom_category = excluded.custom_category,
                  is_hidden = 0,
                  updated_at = datetime('now', 'localtime')
              `).bind(currentUser.id, row.id, targetCategory)
            )
          }
          affected++
        } else if (action === 'delete') {
          if (isOwn) {
            stmts.push(
              env.DB.prepare('DELETE FROM websites WHERE id = ? AND user_id = ?').bind(row.id, currentUser.id)
            )
          } else {
            stmts.push(
              env.DB.prepare(`
                INSERT INTO user_website_overrides (user_id, website_id, is_hidden, updated_at)
                VALUES (?, ?, 1, datetime('now', 'localtime'))
                ON CONFLICT(user_id, website_id) DO UPDATE SET
                  is_hidden = 1,
                  updated_at = datetime('now', 'localtime')
              `).bind(currentUser.id, row.id)
            )
          }
          affected++
        }
      }
    }

    const batchSize = 50
    for (let i = 0; i < stmts.length; i += batchSize) {
      await env.DB.batch(stmts.slice(i, i + batchSize))
    }

    return jsonResponse({
      success: true,
      affected,
      message: `批量操作完成，共处理 ${affected} 个网站`
    })
  } catch (error) {
    console.error('批量操作失败:', error)
    return jsonResponse({
      error: '批量操作失败',
      message: error.message
    }, 500)
  }
}

