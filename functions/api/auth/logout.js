/**
 * 用户登出 API
 *
 * 功能：撤销当前会话（使 token 失效）
 */

import {
  revokeSession,
  revokeAllUserSessions,
  authenticateRequest,
  extractTokenFromRequest,
  buildClearSessionCookie,
  jsonResponse,
  corsOptionsResponse
} from '../_middleware.js'

export async function onRequest(context) {
  const { request, env } = context

  // CORS 预检
  if (request.method === 'OPTIONS') {
    return corsOptionsResponse(['POST', 'OPTIONS'])
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const clearHeaders = {
    'Set-Cookie': buildClearSessionCookie(request)
  }

  try {
    let body = {}
    try {
      const text = await request.text()
      if (text) body = JSON.parse(text)
    } catch {
      // 允许空请求体
    }

    if (body && body.all === true) {
      const session = await authenticateRequest(request, env)
      if (session) {
        await revokeAllUserSessions(env, session.userId)
        console.log(`✓ 用户 ${session.userId} 已全部设备登出`)
      }
      return jsonResponse({
        success: true,
        message: '已成功登出所有设备'
      }, 200, clearHeaders)
    }

    // 提取 token（兼容 Bearer Token 和 HttpOnly Cookie）
    const token = extractTokenFromRequest(request)
    if (token) {
      const revoked = await revokeSession(env, token)
      if (revoked) {
        console.log('✓ 用户已登出')
      }
    }

    // 幂等返回并清除浏览器 Cookie
    return jsonResponse({
      success: true,
      message: '已成功登出'
    }, 200, clearHeaders)

  } catch (error) {
    console.error('登出错误:', error)
    return jsonResponse({ error: '登出失败: ' + error.message }, 500, clearHeaders)
  }
}
