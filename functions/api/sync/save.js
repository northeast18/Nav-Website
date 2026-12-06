// Cloudflare Pages Functions - 保存数据到云端（安全升级版）
//
// 安全改进：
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
    return corsOptionsResponse(['POST', 'OPTIONS'])
  }

  // 验证会话（兼容 HttpOnly Cookie 与 Bearer Token）
  const user = await authenticateRequest(request, env)
  if (!user) {
    return jsonResponse({ error: '会话无效或已过期，请重新登录' }, 401)
  }

  try {
    const data = await request.json()
    const timestamp = Date.now()

    // 验证数据格式
    if (!data.favorites || !Array.isArray(data.favorites)) {
      return jsonResponse({ error: '数据格式错误' }, 400)
    }

    // 保存数据到 KV
    await env.NAV_KV.put(`favorites:${user.userId}`, JSON.stringify(data.favorites))
    await env.NAV_KV.put(`order:${user.userId}`, JSON.stringify(data.order || {}))
    await env.NAV_KV.put(`categoryOrder:${user.userId}`, JSON.stringify(data.categoryOrder || []))
    await env.NAV_KV.put(`visits:${user.userId}`, JSON.stringify(data.visits || {}))
    await env.NAV_KV.put(`clicks:${user.userId}`, JSON.stringify(data.clicks || {}))
    if (Array.isArray(data.pinned)) {
      await env.NAV_KV.put(`pinned:${user.userId}`, JSON.stringify(data.pinned))
    }
    if (data.preferences && typeof data.preferences === 'object') {
      await env.NAV_KV.put(`preferences:${user.userId}`, JSON.stringify(data.preferences))
    }
    await env.NAV_KV.put(`timestamp:${user.userId}`, timestamp.toString())

    return jsonResponse({
      success: true,
      timestamp
    })
  } catch (error) {
    return jsonResponse({ error: '保存失败: ' + error.message }, 500)
  }
}
