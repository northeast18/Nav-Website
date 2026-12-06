import {
  authorizeMaintenanceRequest,
  jsonResponse,
  corsOptionsResponse
} from '../_middleware.js'

// 清空数据库 - 危险操作，强制运维鉴权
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
    const beforeResult = await env.DB.prepare('SELECT COUNT(*) as count FROM websites').first()
    const beforeCount = beforeResult.count

    await env.DB.prepare('DELETE FROM websites').run()

    return jsonResponse({
      success: true,
      deletedCount: beforeCount
    })

  } catch (error) {
    console.error('清空数据库失败:', error)
    return jsonResponse({
      error: '清空失败',
      message: error.message
    }, 500)
  }
}
