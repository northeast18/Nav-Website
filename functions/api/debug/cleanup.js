import {
  authorizeMaintenanceRequest,
  jsonResponse,
  corsOptionsResponse
} from '../_middleware.js'

// 清理重复数据 - 按用户作用域保留每个 URL 的第一条记录（强制运维鉴权）
export async function onRequest(context) {
  const { request, env } = context

  // CORS
  if (request.method === 'OPTIONS') {
    return corsOptionsResponse(['POST', 'OPTIONS'])
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const auth = await authorizeMaintenanceRequest(request, env)
  if (!auth.authorized) {
    return auth.response
  }

  try {
    // 读取所有数据
    const result = await env.DB.prepare('SELECT * FROM websites ORDER BY id').all()

    if (!result.results) {
      return jsonResponse({ error: '无法读取数据' }, 500)
    }

    const beforeCount = result.results.length

    // 按 user_id 作用域去重（防止跨用户误删相同 URL 的书签），保留 ID 最小的
    const urlMap = new Map()
    const idsToDelete = []

    result.results.forEach(row => {
      const scopeKey = `${row.user_id ?? 'public'}::${row.url}`
      if (urlMap.has(scopeKey)) {
        idsToDelete.push(row.id)
      } else {
        urlMap.set(scopeKey, row.id)
      }
    })

    // 删除重复的记录
    let deletedCount = 0
    for (const id of idsToDelete) {
      await env.DB.prepare('DELETE FROM websites WHERE id = ?').bind(id).run()
      deletedCount++
    }

    // 获取剩余记录数
    const afterResult = await env.DB.prepare('SELECT COUNT(*) as count FROM websites').first()
    const afterCount = afterResult.count

    return jsonResponse({
      success: true,
      beforeCount,
      deletedCount,
      afterCount
    })

  } catch (error) {
    console.error('清理重复数据失败:', error)
    return jsonResponse({
      error: '清理失败',
      message: error.message
    }, 500)
  }
}
