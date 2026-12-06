/**
 * 添加新网站到 D1 数据库（多租户与细粒度私密支持）
 *
 * 逻辑：
 * - 用户登录添加：绑定到该用户的私有库 (user_id = user.id, is_public = 0)，仅自己可见
 * - 管理员添加：默认添加到全站公共底座 (user_id = NULL, is_public = 1)，支持显式设为私密 (is_public = 0)
 */

import {
  authorizeWriteRequest,
  isSafeHttpUrl,
  jsonResponse,
  corsOptionsResponse
} from '../_middleware.js'

export async function onRequest(context) {
  const { request, env } = context

  // CORS
  if (request.method === 'OPTIONS') {
    return corsOptionsResponse(['POST', 'OPTIONS'])
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  // 统一写操作鉴权（含频率限制，且防止未配置 ADMIN_PASSWORD 时 null === null 绕过）
  const auth = await authorizeWriteRequest(request, env, {
    allowUser: true,
    allowAdmin: true,
    rateLimitAction: 'admin'
  })
  if (!auth.authorized) {
    return auth.response
  }

  const { isAdmin, currentUser } = auth

  // 验证数据
  const data = await request.json()

  if (!data.name || !data.url || !data.category) {
    return jsonResponse({ error: '缺少必填字段: name, url, category' }, 400)
  }

  if (!isSafeHttpUrl(data.url)) {
    return jsonResponse({ error: '网站链接必须为合法的 http:// 或 https:// 地址' }, 400)
  }

  if (data.lanUrl && !isSafeHttpUrl(data.lanUrl)) {
    return jsonResponse({ error: '内网链接必须为合法的 http:// 或 https:// 地址' }, 400)
  }

  if (
    data.iconUrl &&
    !data.iconUrl.startsWith('/') &&
    !data.iconUrl.startsWith('text-icon:') &&
    !data.iconUrl.startsWith('text:') &&
    !isSafeHttpUrl(data.iconUrl)
  ) {
    return jsonResponse({ error: '图标链接格式不安全或不受支持' }, 400)
  }

  // 图标补全
  let iconUrl = data.iconUrl || ''
  if (!iconUrl && data.url) {
    try {
      const hostname = new URL(data.url.trim()).hostname.replace(/^www\./, '')
      if (hostname) {
        iconUrl = `/api/icon?domain=${hostname}`
      }
    } catch (e) {
      // ignore
    }
  }

  // 租户归属设定：已登录用户添加为私有网站(is_public=0)，管理员默认为公共底座(支持显式设为私密)
  let targetUserId = currentUser ? currentUser.id : null
  let isPublic = isAdmin ? (data.isPublic === undefined ? 1 : (data.isPublic ? 1 : 0)) : 0

  // 检查目标分类是否被设为私密分类
  let isPrivateCategory = data.category === '私密' || data.category === '我的服务'
  if (!isPrivateCategory) {
    try {
      const catMeta = await env.DB.prepare(
        'SELECT is_public FROM categories WHERE name = ? AND user_id IS NULL LIMIT 1'
      ).bind(data.category).first()
      if (catMeta && catMeta.is_public === 0) {
        isPrivateCategory = true
      }
    } catch {
      // categories 表尚未迁移时忽略
    }
  }

  if (isPrivateCategory) {
    isPublic = 0
    if ((data.category === '私密' || data.category === '我的服务') && !targetUserId) {
      try {
        const firstUser = await env.DB.prepare('SELECT id FROM users ORDER BY id ASC LIMIT 1').first()
        if (firstUser) targetUserId = firstUser.id
      } catch (e) {
        // ignore
      }
    }
  }

  try {
    let result
    try {
      result = await env.DB.prepare(`
        INSERT INTO websites (user_id, is_public, name, url, category, desc, icon_url, lan_url, dark_icon)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        targetUserId,
        isPublic,
        data.name,
        data.url.trim(),
        data.category,
        data.desc || '',
        iconUrl,
        data.lanUrl ? data.lanUrl.trim() : '',
        data.darkIcon ? 1 : 0
      ).run()
    } catch (schemaErr) {
      // 兼容尚未执行新迁移的情况
      console.warn('插入新字段失败，降级执行旧结构插入:', schemaErr.message)
      result = await env.DB.prepare(`
        INSERT INTO websites (name, url, category, desc, icon_url, lan_url, dark_icon)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).bind(
        data.name,
        data.url.trim(),
        data.category,
        data.desc || '',
        iconUrl,
        data.lanUrl ? data.lanUrl.trim() : '',
        data.darkIcon ? 1 : 0
      ).run()
    }

    const lastId = result.meta.last_row_id

    return jsonResponse({
      success: true,
      id: lastId,
      isPublic: isPublic === 1,
      message: isAdmin
        ? (isPublic === 1 ? `公共网站 "${data.name}" 已添加到「${data.category}」` : `私密网站 "${data.name}" 已添加到「${data.category}」（仅登录可见）`)
        : `私有网站 "${data.name}" 已添加到您的个人「${data.category}」分类`
    })

  } catch (error) {
    console.error('添加网站失败:', error)

    if (error.message.includes('UNIQUE')) {
      return jsonResponse({ error: '该网址已存在' }, 409)
    }

    return jsonResponse({
      error: '添加失败',
      message: error.message
    }, 500)
  }
}
