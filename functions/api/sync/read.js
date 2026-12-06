// Cloudflare Pages Functions - 读取云端数据（安全升级版）
//
// 安全改进：
// - 移除 userId 查询参数
// - 仅支持 Authorization Bearer token 验证
// - 使用会话验证而不是直接使用 userId

import {
  authenticateRequest,
  jsonResponse,
  corsOptionsResponse
} from '../_middleware.js'

export async function onRequest(context) {
  const { request, env } = context

  // CORS 预检
  if (request.method === 'OPTIONS') {
    return corsOptionsResponse(['GET', 'POST', 'OPTIONS'])
  }

  // 验证会话（兼容 HttpOnly Cookie 与 Bearer Token）
  const user = await authenticateRequest(request, env)
  if (!user) {
    return jsonResponse({ error: '会话无效或已过期，请重新登录' }, 401)
  }

  try {
    // 从 KV 读取数据
    const favorites = await env.NAV_KV.get(`favorites:${user.userId}`, 'json')
    const order = await env.NAV_KV.get(`order:${user.userId}`, 'json')
    const categoryOrder = await env.NAV_KV.get(`categoryOrder:${user.userId}`, 'json')
    const visits = await env.NAV_KV.get(`visits:${user.userId}`, 'json')
    const clicks = await env.NAV_KV.get(`clicks:${user.userId}`, 'json')
    const pinned = await env.NAV_KV.get(`pinned:${user.userId}`, 'json')
    const preferences = await env.NAV_KV.get(`preferences:${user.userId}`, 'json')
    const timestamp = await env.NAV_KV.get(`timestamp:${user.userId}`)

    return jsonResponse({
      favorites: favorites || [],
      order: order || {},
      categoryOrder: categoryOrder || [],
      visits: visits || {},
      clicks: clicks || {},
      pinned: pinned || [],
      preferences: preferences || null,
      timestamp: timestamp ? parseInt(timestamp) : null
    })
  } catch (error) {
    return jsonResponse({ error: '读取失败: ' + error.message }, 500)
  }
}
