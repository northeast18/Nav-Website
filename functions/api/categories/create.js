import {
  authorizeWriteRequest,
  jsonResponse,
  corsOptionsResponse
} from '../_middleware.js'

// 创建新分类（已登录用户无需管理员密码直接创建私有分类，管理员可创建全局公共或私密分类）
export async function onRequest(context) {
  const { request, env } = context

  // CORS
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

  try {
    const { name, isPublic: requestedPublic } = await request.json()

    if (!name || !String(name).trim()) {
      return jsonResponse({ error: '缺少分类名称' }, 400)
    }

    const trimmedName = String(name).trim()
    const targetUserId = currentUser ? currentUser.id : null
    const isPrivateReserved = trimmedName === '私密' || trimmedName === '我的服务'
    const isPublic = isAdmin && !isPrivateReserved ? (requestedPublic === false ? 0 : 1) : 0

    // 检查分类在该作用域下是否已存在
    const existingCategory = await env.DB.prepare(
      'SELECT COUNT(*) as count FROM websites WHERE category = ? AND (user_id = ? OR (is_public = 1 AND ? = 1))'
    ).bind(trimmedName, targetUserId, isPublic).first()

    if (existingCategory && existingCategory.count > 0) {
      return jsonResponse({ error: '该分类已存在' }, 409)
    }

    // 同步记录分类元数据（若未迁移 categories 表则安全忽略）
    try {
      await env.DB.prepare(
        'INSERT INTO categories (name, user_id, is_public) VALUES (?, ?, ?)'
      ).bind(trimmedName, targetUserId, isPublic).run()
    } catch {
      // categories 表尚未迁移时忽略
    }

    // 插入占位符网站，确保分类可以通过 /api/websites/read 正常显示
    try {
      await env.DB.prepare(
        "INSERT INTO websites (user_id, is_public, name, url, category, desc, icon_url, dark_icon) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(targetUserId, isPublic, '__placeholder__', '__placeholder__', trimmedName, '', '', 0).run()
    } catch (e) {
      // 兼容旧表结构
      await env.DB.prepare(
        "INSERT INTO websites (name, url, category, desc, icon_url, dark_icon) VALUES (?, ?, ?, ?, ?, ?)"
      ).bind('__placeholder__', '__placeholder__', trimmedName, '', '', 0).run()
    }

    return jsonResponse({
      success: true,
      isPublic: isPublic === 1,
      message: isAdmin
        ? (isPublic === 1 ? `全局公共分类「${trimmedName}」创建成功` : `全局私密分类「${trimmedName}」创建成功`)
        : `个人分类「${trimmedName}」创建成功`,
      category: trimmedName
    })

  } catch (error) {
    console.error('创建分类失败:', error)
    return jsonResponse({
      error: '创建失败',
      message: error.message
    }, 500)
  }
}
