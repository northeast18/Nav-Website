import {
  authenticateRequest,
  jsonResponse,
  corsOptionsResponse
} from '../_middleware.js'

// 从 D1 数据库读取网站数据（支持多租户、细粒度私密控制与用户个性化覆盖）
export async function onRequest(context) {
  const { request, env } = context

  // CORS
  if (request.method === 'OPTIONS') {
    return corsOptionsResponse(['GET', 'OPTIONS'])
  }

  if (request.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  try {
    // 检查登录态（兼容 HttpOnly Cookie 与 Bearer Token）
    let currentUser = null
    try {
      currentUser = await authenticateRequest(request, env)
    } catch (e) {
      console.warn('验证用户会话失败:', e)
    }

    // 读取分类元数据（若尚未迁移 categories 表则安全降级）
    const privateGlobalCategories = new Set(['私密', '我的服务'])
    const privateUserCategories = new Set()
    try {
      const catResult = await env.DB.prepare('SELECT name, user_id, is_public FROM categories').all()
      for (const cat of catResult.results || []) {
        if (cat.is_public === 0) {
          if (cat.user_id === null || cat.user_id === undefined) {
            privateGlobalCategories.add(cat.name)
          } else if (currentUser && cat.user_id === currentUser.userId) {
            privateUserCategories.add(cat.name)
          }
        }
      }
    } catch {
      // categories 表尚未创建时优雅降级
    }

    let rows = []

    if (currentUser) {
      // 1. 已登录用户：
      // - 查询公共底座（排除“私密”和“我的服务”，因为它们是严格私有的个人库）
      // - 查询当前登录用户自建的私有网站
      // - 兼容历史未绑定 user_id 的全局私密卡片（仅首位用户/管理员可见，新注册用户不可见）
      // - 应用用户的个性化自定义覆盖 (user_website_overrides)
      try {
        const stmt = env.DB.prepare(`
          SELECT 
            w.id,
            COALESCE(o.custom_name, w.name) as name,
            COALESCE(o.custom_url, w.url) as url,
            COALESCE(o.custom_category, w.category) as category,
            COALESCE(o.custom_desc, w.desc) as desc,
            COALESCE(o.custom_icon_url, w.icon_url) as icon_url,
            COALESCE(o.custom_lan_url, w.lan_url) as lan_url,
            COALESCE(o.custom_dark_icon, w.dark_icon) as dark_icon,
            COALESCE(o.custom_sort_order, w.sort_order, 0) as sort_order,
            w.user_id,
            w.is_public,
            COALESCE(o.is_hidden, 0) as is_hidden,
            CASE WHEN w.user_id = ? THEN 1 ELSE 0 END as is_mine
          FROM websites w
          LEFT JOIN user_website_overrides o ON w.id = o.website_id AND o.user_id = ?
          WHERE (
            (w.is_public = 1 AND w.category NOT IN ('私密', '我的服务'))
            OR w.user_id = ?
            OR (w.user_id IS NULL AND w.is_public = 0 AND ? = (SELECT id FROM users ORDER BY id ASC LIMIT 1))
          )
            AND COALESCE(o.is_hidden, 0) = 0
          ORDER BY sort_order ASC, category, name
        `).bind(currentUser.userId, currentUser.userId, currentUser.userId, currentUser.userId)

        const result = await stmt.all()
        rows = result.results || []
      } catch (err) {
        // 兼容尚未执行 004_ux_features 迁移或多租户表尚未迁移的情况
        console.warn('联合排序查询失败，尝试降级查询:', err.message)
        try {
          const stmtNoSort = env.DB.prepare(`
            SELECT 
              w.id,
              COALESCE(o.custom_name, w.name) as name,
              COALESCE(o.custom_url, w.url) as url,
              COALESCE(o.custom_category, w.category) as category,
              COALESCE(o.custom_desc, w.desc) as desc,
              COALESCE(o.custom_icon_url, w.icon_url) as icon_url,
              COALESCE(o.custom_lan_url, w.lan_url) as lan_url,
              COALESCE(o.custom_dark_icon, w.dark_icon) as dark_icon,
              w.user_id,
              w.is_public,
              COALESCE(o.is_hidden, 0) as is_hidden,
              CASE WHEN w.user_id = ? THEN 1 ELSE 0 END as is_mine
            FROM websites w
            LEFT JOIN user_website_overrides o ON w.id = o.website_id AND o.user_id = ?
            WHERE (
              (w.is_public = 1 AND w.category NOT IN ('私密', '我的服务'))
              OR w.user_id = ?
              OR (w.user_id IS NULL AND w.is_public = 0 AND ? = (SELECT id FROM users ORDER BY id ASC LIMIT 1))
            )
              AND COALESCE(o.is_hidden, 0) = 0
            ORDER BY category, name
          `).bind(currentUser.userId, currentUser.userId, currentUser.userId, currentUser.userId)
          const resNoSort = await stmtNoSort.all()
          rows = resNoSort.results || []
        } catch {
          const fallback = await env.DB.prepare('SELECT * FROM websites ORDER BY category, name').all()
          rows = fallback.results || []
        }
      }
    } else {
      // 2. 未登录访客：只读取明确标记为 is_public = 1 的公共底座网站，严格排除私密卡片
      try {
        const stmt = env.DB.prepare(`
          SELECT * FROM websites
          WHERE is_public = 1
            AND category NOT IN ('私密', '我的服务')
          ORDER BY COALESCE(sort_order, 0) ASC, category, name
        `)
        const result = await stmt.all()
        rows = result.results || []
      } catch (err) {
        try {
          const fallbackNoSort = await env.DB.prepare(`
            SELECT * FROM websites
            WHERE is_public = 1
              AND category NOT IN ('私密', '我的服务')
            ORDER BY category, name
          `).all()
          rows = fallbackNoSort.results || []
        } catch {
          const fallback = await env.DB.prepare("SELECT * FROM websites WHERE category NOT IN ('私密', '我的服务') ORDER BY category, name").all()
          rows = fallback.results || []
        }
      }
      // 二次过滤：隐藏被设为私密的自定义分类及其下的书签
      rows = rows.filter(row => !privateGlobalCategories.has(row.category || '默认'))
    }

    // 按分类组织数据
    const categorized = {}

    rows.forEach(row => {
      const categoryName = row.category || '默认'
      const isCatPublic = !privateGlobalCategories.has(categoryName) && !privateUserCategories.has(categoryName)

      if (!categorized[categoryName]) {
        categorized[categoryName] = {
          category: categoryName,
          isPublic: isCatPublic,
          items: []
        }
      }

      // 过滤掉占位符网站，仅仅让它维持分类的存在
      if (row.name !== '__placeholder__' && row.url !== '__placeholder__') {
        const rowIsPublic = row.is_public !== 0 && isCatPublic
        categorized[categoryName].items.push({
          id: row.id,
          name: row.name,
          url: row.url,
          desc: row.desc || '',
          iconUrl: row.icon_url || '',
          lanUrl: row.lan_url || null,
          darkIcon: row.dark_icon === 1,
          sortOrder: row.sort_order ?? 0,
          isPublic: rowIsPublic,
          isMine: row.is_mine === 1 || (currentUser && row.user_id === currentUser.userId)
        })
      }
    })

    // 已登录用户保证包含“私密”分类对象（即使该用户刚注册，私密列表为空）
    if (currentUser && !categorized['私密']) {
      categorized['私密'] = {
        category: '私密',
        isPublic: false,
        items: []
      }
    }

    // 转换为数组格式
    const navItems = Object.values(categorized)

    return jsonResponse({ navItems })

  } catch (error) {
    console.error('读取网站数据失败:', error)
    return jsonResponse({
      error: '读取数据失败',
      message: error.message
    }, 500)
  }
}
