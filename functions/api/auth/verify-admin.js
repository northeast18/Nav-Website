/**
 * 验证站长管理员密码 API
 *
 * 用于开启前端「站长底座模式」时校验管理员密码是否正确
 */

import {
  jsonResponse,
  corsOptionsResponse,
  getClientIp,
  checkRateLimit,
  recordFailedAttempt,
  clearFailedAttempts,
  getAdminPassword,
  timingSafeEqual
} from '../_middleware.js'

export async function onRequest(context) {
  const { request, env } = context

  if (request.method === 'OPTIONS') {
    return corsOptionsResponse(['POST', 'OPTIONS'])
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  try {
    const clientIp = getClientIp(request)
    const isLocked = await checkRateLimit(env, clientIp, 'admin')
    if (isLocked) {
      return jsonResponse({
        error: '尝试次数过多，请15分钟后再试',
        locked: true
      }, 429)
    }

    const { password } = await request.json()
    if (!password) {
      return jsonResponse({ error: '请输入管理员密码' }, 400)
    }

    const correctAdminPassword = await getAdminPassword(env)
    if (!correctAdminPassword) {
      return jsonResponse({ error: '服务器配置错误：管理员密码未设置' }, 500)
    }

    if (!timingSafeEqual(password, correctAdminPassword)) {
      await recordFailedAttempt(env, clientIp, 'admin')
      return jsonResponse({ error: '管理员密码错误' }, 401)
    }

    await clearFailedAttempts(env, clientIp, 'admin')

    return jsonResponse({
      success: true,
      message: '管理员密码验证成功'
    })
  } catch (error) {
    console.error('验证管理员密码失败:', error)
    return jsonResponse({ error: '验证失败: ' + error.message }, 500)
  }
}

