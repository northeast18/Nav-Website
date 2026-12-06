/**
 * 当前登录会话校验 API
 *
 * 用于前端在页面刷新后校验 HttpOnly Cookie 或 Bearer 会话是否依然有效
 */

import {
  authenticateRequest,
  jsonResponse,
  corsOptionsResponse
} from '../_middleware.js'

export async function onRequest(context) {
  const { request, env } = context

  if (request.method === 'OPTIONS') {
    return corsOptionsResponse(['GET', 'OPTIONS'])
  }

  if (request.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const session = await authenticateRequest(request, env)
  if (!session) {
    return jsonResponse({ authenticated: false })
  }

  return jsonResponse({
    authenticated: true,
    userId: session.userId,
    username: session.username
  })
}

