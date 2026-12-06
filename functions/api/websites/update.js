import {
  authorizeWriteRequest,
  isSafeHttpUrl,
  jsonResponse,
  corsOptionsResponse
} from '../_middleware.js'

// 更新网站信息（支持管理员更新公共底座 / 用户更新私有卡片或个性化覆盖公共卡片）
export async function onRequest(context) {
  const { request, env } = context

  // CORS
  if (request.method === 'OPTIONS') {
    return corsOptionsResponse(['PUT', 'OPTIONS'])
  }

  if (request.method !== 'PUT') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  // 统一写操作鉴权（包含防暴破限流、Admin 密码校验和 Cookie/Bearer 会话）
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

  if (!data.id) {
    return jsonResponse({ error: '缺少必填字段: id' }, 400)
  }

  if (!data.name || !data.url) {
    return jsonResponse({ error: '缺少必填字段: name, url' }, 400)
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

  try {
    // 查询完整网站字段（用于校验归属权及覆盖默认值）
    const existing = await env.DB.prepare(
      'SELECT id, name, url, category, desc, icon_url, lan_url, dark_icon, user_id, is_public FROM websites WHERE id = ?'
    )
      .bind(data.id)
      .first()

    if (!existing) {
      return jsonResponse({ error: '网站不存在' }, 404)
    }

    // 1. 管理员操作：直接修改底层 websites 表
    if (isAdmin) {
      const updates = []
      const values = []

      const targetCategory = data.category !== undefined ? data.category : existing.category
      if (data.name !== undefined) { updates.push('name = ?'); values.push(data.name) }
      if (data.url !== undefined) { updates.push('url = ?'); values.push(data.url.trim()) }
      if (data.category !== undefined) { updates.push('category = ?'); values.push(data.category) }
      if (data.desc !== undefined) { updates.push('desc = ?'); values.push(data.desc) }
      if (data.iconUrl !== undefined) { updates.push('icon_url = ?'); values.push(data.iconUrl) }
      if (data.lanUrl !== undefined) { updates.push('lan_url = ?'); values.push(data.lanUrl ? data.lanUrl.trim() : '') }
      if (data.darkIcon !== undefined) { updates.push('dark_icon = ?'); values.push(data.darkIcon ? 1 : 0) }
      if (data.isPublic !== undefined) {
        const nextPublic = (targetCategory === '私密' || targetCategory === '我的服务') ? 0 : (data.isPublic ? 1 : 0)
        updates.push('is_public = ?')
        values.push(nextPublic)
      }

      updates.push('updated_at = datetime("now", "localtime")')
      values.push(data.id)

      const sql = `UPDATE websites SET ${updates.join(', ')} WHERE id = ?`
      await env.DB.prepare(sql).bind(...values).run()

      return jsonResponse({
        success: true,
        message: `公共底座网站 "${data.name}" 已更新（全局生效）`
      })
    }

    // 2. 个人用户登录操作
    const isUserOwnCard = currentUser && existing.user_id === currentUser.id

    if (isUserOwnCard) {
      // 2.1 修改自己创建的私有卡片：直接更新属于该用户的 websites 记录
      const updates = []
      const values = []

      if (data.name !== undefined) { updates.push('name = ?'); values.push(data.name) }
      if (data.url !== undefined) { updates.push('url = ?'); values.push(data.url.trim()) }
      if (data.category !== undefined) { updates.push('category = ?'); values.push(data.category) }
      if (data.desc !== undefined) { updates.push('desc = ?'); values.push(data.desc) }
      if (data.iconUrl !== undefined) { updates.push('icon_url = ?'); values.push(data.iconUrl) }
      if (data.lanUrl !== undefined) { updates.push('lan_url = ?'); values.push(data.lanUrl ? data.lanUrl.trim() : '') }
      if (data.darkIcon !== undefined) { updates.push('dark_icon = ?'); values.push(data.darkIcon ? 1 : 0) }

      updates.push('updated_at = datetime("now", "localtime")')
      values.push(data.id)
      values.push(currentUser.id)

      const sql = `UPDATE websites SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`
      await env.DB.prepare(sql).bind(...values).run()

      return jsonResponse({
        success: true,
        message: `私有网站 "${data.name}" 已更新`
      })
    } else {
      // 防 IDOR 越权：非本人卡片必须是允许公开可见的公共底座卡片
      if (existing.is_public !== 1 || existing.category === '私密' || existing.category === '我的服务') {
        return jsonResponse({ error: '网站不存在' }, 404)
      }

      // 2.2 修改公共网站：不改变公共底座，只记录为当前登录账号的个性化覆盖 (user_website_overrides)
      try {
        await env.DB.prepare(`
          INSERT INTO user_website_overrides (
            user_id, website_id, custom_name, custom_url, custom_category, custom_desc, custom_icon_url, custom_lan_url, custom_dark_icon, is_hidden, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, datetime('now', 'localtime'))
          ON CONFLICT(user_id, website_id) DO UPDATE SET
            custom_name = excluded.custom_name,
            custom_url = excluded.custom_url,
            custom_category = excluded.custom_category,
            custom_desc = excluded.custom_desc,
            custom_icon_url = excluded.custom_icon_url,
            custom_lan_url = excluded.custom_lan_url,
            custom_dark_icon = excluded.custom_dark_icon,
            is_hidden = 0,
            updated_at = datetime('now', 'localtime')
        `).bind(
          currentUser.id,
          data.id,
          data.name,
          data.url.trim(),
          data.category || existing.category,
          data.desc !== undefined ? data.desc : (existing.desc || ''),
          data.iconUrl !== undefined ? data.iconUrl : (existing.icon_url || ''),
          data.lanUrl !== undefined ? (data.lanUrl ? data.lanUrl.trim() : '') : (existing.lan_url || ''),
          data.darkIcon !== undefined ? (data.darkIcon ? 1 : 0) : (existing.dark_icon || 0)
        ).run()

        return jsonResponse({
          success: true,
          message: `网站 "${data.name}" 已在您的账户中保存修改（未修改全局公共底座）`
        })
      } catch (err) {
        console.error('保存个性化覆盖失败:', err)
        return jsonResponse({ error: '保存个性化修改失败: ' + err.message }, 500)
      }
    }

  } catch (error) {
    console.error('更新网站失败:', error)
    return jsonResponse({
      error: '更新失败',
      message: error.message
    }, 500)
  }
}
