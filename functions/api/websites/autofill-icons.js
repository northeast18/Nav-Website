/**
 * 自动填充网站图标 API
 * 
 * 根据网址自动获取并填充图标链接，持久化存入 Cloudflare R2
 * 支持两种模式：
 * 1. 批量填充：为数据库中所有缺少图标或外部死链的网站自动抓取并存入 R2
 * 2. 单个填充：根据提供的 URL 自动获取图标
 */

import {
  authorizeWriteRequest,
  isBlockedHost,
  jsonResponse,
  corsOptionsResponse
} from '../_middleware.js'

function extractHostname(input) {
  if (!input) return ''
  try {
    let raw = input.trim()
    if (!raw.startsWith('http://') && !raw.startsWith('https://')) {
      raw = 'https://' + raw
    }
    const hostname = new URL(raw).hostname.toLowerCase()
    return hostname.replace(/^www\./, '')
  } catch (e) {
    return input.replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '').toLowerCase()
  }
}

async function getAutoIconUrl(url, env) {
  try {
    const hostname = extractHostname(url)
    if (!hostname || isBlockedHost(hostname)) return ''

    const r2Key = `icons/${hostname}.png`

    // 如果绑定了 R2，优先检查或写入 R2
    if (env && env.NAV_IMAGES) {
      try {
        const existing = await env.NAV_IMAGES.get(r2Key)
        if (existing) {
          return `/api/img/${r2Key}`
        }

        // 尝试抓取候选源并直接写入 R2
        const sources = [
          `https://www.google.com/s2/favicons?domain=${hostname}&sz=128`,
          `https://icons.duckduckgo.com/ip3/${hostname}.ico`,
          `https://${hostname}/favicon.ico`,
          `https://icon.horse/icon/${hostname}`
        ]

        for (const source of sources) {
          try {
            const controller = new AbortController()
            const timeoutId = setTimeout(() => controller.abort(), 3500)
            const res = await fetch(source, {
              headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
              signal: controller.signal
            })
            clearTimeout(timeoutId)

            if (res.ok) {
              const cType = res.headers.get('content-type') || ''
              if (cType.includes('image') || cType.includes('icon') || cType.includes('octet-stream')) {
                const buf = await res.arrayBuffer()
                if (buf && buf.byteLength > 40) {
                  await env.NAV_IMAGES.put(r2Key, buf, {
                    httpMetadata: { contentType: cType.includes('image') ? cType : 'image/png' },
                    customMetadata: { domain: hostname, updatedAt: new Date().toISOString() }
                  })
                  return `/api/img/${r2Key}`
                }
              }
            }
          } catch (e) {
            // 继续下一个候选源
          }
        }
      } catch (r2Err) {
        console.warn(`[AutoFill] R2 操作失败:`, r2Err.message)
      }
    }

    // 默认使用本地 /api/icon 服务端代抓与缓存
    return `/api/icon?domain=${hostname}`
  } catch (e) {
    return ''
  }
}

export async function onRequest(context) {
  const { request, env } = context

  // CORS
  if (request.method === 'OPTIONS') {
    return corsOptionsResponse(['POST', 'GET', 'OPTIONS'])
  }

  try {
    // 强制鉴权（必须登录或提供管理员密码，防止未授权泄露私密站点或滥用抓取）
    const auth = await authorizeWriteRequest(request, env, {
      allowUser: true,
      allowAdmin: true,
      rateLimitAction: 'admin'
    })
    if (!auth.authorized) {
      return auth.response
    }

    if (request.method === 'POST') {
      // 批量填充模式：按权限作用域为网站填充图标
      return await handleBatchAutoFill(request, env, auth)
    } else if (request.method === 'GET') {
      // 单个获取模式：根据 URL 获取图标
      return await handleSingleIcon(request, env)
    } else {
      return jsonResponse({ error: 'Method not allowed' }, 405)
    }

  } catch (error) {
    console.error('自动填充图标失败:', error)
    return jsonResponse({
      error: '操作失败',
      message: error.message
    }, 500)
  }
}

// 批量自动填充
async function handleBatchAutoFill(request, env, auth) {
  const data = await request.json().catch(() => ({}))

  const limit = Math.min(Math.max(parseInt(data.limit, 10) || 150, 1), 300)
  const dryRun = data.dryRun || false
  const { isAdmin, currentUser } = auth

  const iconCondition = `(icon_url IS NULL
       OR icon_url = ''
       OR icon_url LIKE '%google.com/s2/favicons%'
       OR icon_url LIKE '%favicon.im%'
       OR icon_url LIKE '%api.iowen.cn%')`

  // 按角色作用域查询，防止普通用户越权读取或修改全库私密卡片
  const result = isAdmin
    ? await env.DB.prepare(`
        SELECT id, url, name, icon_url FROM websites
        WHERE ${iconCondition}
        LIMIT ?
      `).bind(limit).all()
    : await env.DB.prepare(`
        SELECT id, url, name, icon_url FROM websites
        WHERE user_id = ? AND ${iconCondition}
        LIMIT ?
      `).bind(currentUser.id, limit).all()

  const websites = result.results || []

  if (websites.length === 0) {
    return jsonResponse({
      success: true,
      message: '没有需要填充或修复图标的网站',
      processed: 0
    })
  }

  if (dryRun) {
    const preview = await Promise.all(websites.map(async w => ({
      id: w.id,
      url: w.url,
      name: w.name,
      oldIconUrl: w.icon_url,
      autoIconUrl: await getAutoIconUrl(w.url, env)
    })))
    return jsonResponse({
      success: true,
      message: `发现 ${websites.length} 个网站需要填充图标（试运行模式）`,
      processed: 0,
      preview
    })
  }

  let updated = 0
  const errors = []

  for (const website of websites) {
    try {
      const iconUrl = await getAutoIconUrl(website.url, env)
      if (iconUrl) {
        if (isAdmin) {
          await env.DB.prepare(`
            UPDATE websites SET icon_url = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).bind(iconUrl, website.id).run()
        } else {
          await env.DB.prepare(`
            UPDATE websites SET icon_url = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ? AND user_id = ?
          `).bind(iconUrl, website.id, currentUser.id).run()
        }
        updated++
      }
    } catch (err) {
      errors.push({
        id: website.id,
        name: website.name,
        error: err.message
      })
    }
  }

  return jsonResponse({
    success: true,
    message: `成功为 ${updated} 个网站更新持久化图标`,
    processed: updated,
    errors: errors.length > 0 ? errors : undefined
  })
}

// 单个图标获取
async function handleSingleIcon(request, env) {
  const url = new URL(request.url).searchParams.get('url')

  if (!url) {
    return jsonResponse({ error: '缺少 URL 参数' }, 400)
  }

  const iconUrl = await getAutoIconUrl(url, env)

  if (!iconUrl) {
    return jsonResponse({ error: '无法从 URL 中提取域名' }, 400)
  }

  return jsonResponse({
    success: true,
    url: url,
    iconUrl: iconUrl
  })
}
