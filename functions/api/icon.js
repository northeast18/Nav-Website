/**
 * Cloudflare Pages Function: /api/icon
 *
 * 作用：服务端代抓并持久化缓存网站图标
 * 解决国内移动端/无代理环境下无法访问境外图标源，以及现代 SPA 网站图标不在 /favicon.ico 的问题
 *
 * 流程：
 * 1. 解析请求中的 domain 和可选的 url 参数（保留协议与端口）
 * 2. 检查 Cloudflare R2 (env.NAV_IMAGES) 中是否已有缓存（非 refresh=1 时直接返回）
 * 3. 若未命中缓存，按以下优先级抓取：
 *    a. 解析目标站点首页 HTML 中的 <link rel="icon|shortcut icon|apple-touch-icon">
 *    b. 站点根目录 /favicon.svg、/favicon.png、/favicon.ico
 *    c. 第三方聚合源：Google S2 Favicon、DuckDuckGo、Icon Horse
 * 4. 成功获取后，存入 R2 缓存并返回
 * 5. 若全部失败，返回默认 SVG 地球占位符
 */

import {
  isBlockedHost,
  isSafeHttpUrl,
  authenticateRequest,
  extractBearerToken,
  getAdminPassword,
  timingSafeEqual
} from './_middleware.js'

const DEFAULT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#6b7280" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>`
const MAX_ICON_BYTES = 1024 * 1024 // 1MB

function defaultIconResponse(maxAgeSeconds = 3600) {
  return new Response(DEFAULT_SVG, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': `public, max-age=${maxAgeSeconds}`,
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox"
    }
  })
}

async function isRequestAuthenticated(request, env) {
  const bearerToken = extractBearerToken(request)
  if (bearerToken) {
    const adminPassword = await getAdminPassword(env)
    if (adminPassword && timingSafeEqual(bearerToken, adminPassword)) {
      return { isAdmin: true, user: null }
    }
  }
  const user = await authenticateRequest(request, env)
  return { isAdmin: false, user }
}

function parseTarget(domainParam, urlParam) {
  const rawInput = (urlParam || domainParam || '').trim()
  if (!rawInput) return { hostname: '', origin: '', cacheKey: '' }

  try {
    const normalized = /^https?:\/\//i.test(rawInput) ? rawInput : `https://${rawInput}`
    const parsed = new URL(normalized)
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '')
    const origin = parsed.origin
    const portSuffix = parsed.port ? `_${parsed.port}` : ''
    return {
      hostname,
      origin,
      cacheKey: `icons/${hostname}${portSuffix}.png`
    }
  } catch (e) {
    const hostname = rawInput.replace(/^https?:\/\//i, '').split('/')[0].split(':')[0].replace(/^www\./i, '').toLowerCase()
    return {
      hostname,
      origin: hostname ? `https://${hostname}` : '',
      cacheKey: hostname ? `icons/${hostname}.png` : ''
    }
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 3500) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        ...(options.headers || {})
      }
    })
    clearTimeout(timeoutId)
    return response
  } catch (e) {
    clearTimeout(timeoutId)
    return null
  }
}

/**
 * 从目标站点 HTML 中提取 <link rel="icon|shortcut icon|apple-touch-icon"> 链接
 */
async function discoverIconsFromHtml(origin) {
  if (!origin || !isSafeHttpUrl(origin)) return []
  try {
    const parsedOrigin = new URL(origin)
    if (isBlockedHost(parsedOrigin.hostname)) return []
  } catch {
    return []
  }

  const res = await fetchWithTimeout(
    origin,
    { headers: { 'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8' } },
    3000
  )
  if (!res || !res.ok) return []

  const contentType = res.headers.get('content-type') || ''
  if (!contentType.includes('text/html') && !contentType.includes('xhtml')) {
    return []
  }

  let html = ''
  try {
    // 仅读取前 64KB，足够覆盖 <head>
    html = (await res.text()).slice(0, 65536)
  } catch (e) {
    return []
  }

  const baseUrl = res.url || origin
  const found = []
  const linkTagRegex = /<link\b[^>]*>/gi
  let match

  while ((match = linkTagRegex.exec(html)) !== null) {
    const tag = match[0]
    const relMatch = tag.match(/\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
    const rel = (relMatch?.[1] || relMatch?.[2] || relMatch?.[3] || '').toLowerCase()
    if (!rel || !/\bicon\b|apple-touch-icon/.test(rel)) continue

    const hrefMatch = tag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
    const href = (hrefMatch?.[1] || hrefMatch?.[2] || hrefMatch?.[3] || '').trim()
    if (!href || href.startsWith('data:')) continue

    try {
      const absoluteUrl = new URL(href, baseUrl).href
      if (!isSafeHttpUrl(absoluteUrl)) continue
      const iconHost = new URL(absoluteUrl).hostname
      if (isBlockedHost(iconHost)) continue
      // 优先 SVG / PNG / apple-touch-icon
      const priority = rel.includes('apple-touch-icon')
        ? 2
        : (absoluteUrl.endsWith('.svg') || absoluteUrl.endsWith('.png') ? 1 : 3)
      found.push({ url: absoluteUrl, priority })
    } catch (e) {
      // ignore invalid href
    }
  }

  found.sort((a, b) => a.priority - b.priority)
  return [...new Set(found.map(item => item.url))]
}

function isLikelyHtml(buf) {
  const head = new TextDecoder('utf-8', { fatal: false }).decode(buf.slice(0, 128)).trim().toLowerCase()
  return head.startsWith('<!doctype html') || head.startsWith('<html') || head.startsWith('<head')
}

async function tryFetchImage(src) {
  if (!isSafeHttpUrl(src)) return null
  try {
    if (isBlockedHost(new URL(src).hostname)) return null
  } catch {
    return null
  }

  const res = await fetchWithTimeout(
    src,
    { headers: { 'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8' } },
    3500
  )
  if (!res || !res.ok) return null

  const cType = (res.headers.get('content-type') || '').toLowerCase()
  if (cType.includes('text/html') || cType.includes('application/json')) return null

  if (!cType.includes('image') && !cType.includes('icon') && !cType.includes('octet-stream') && !cType.includes('svg')) {
    return null
  }

  const buf = await res.arrayBuffer()
  if (!buf || buf.byteLength <= 40 || buf.byteLength > MAX_ICON_BYTES) return null
  if (isLikelyHtml(buf)) return null

  let resolvedType = cType.split(';')[0].trim()
  if (!resolvedType || resolvedType === 'application/octet-stream') {
    resolvedType = src.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : 'image/png'
  }

  return { buffer: buf, contentType: resolvedType }
}

export async function onRequest(context) {
  const { request, env } = context

  // CORS 预检
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '86400'
      }
    })
  }

  if (request.method !== 'GET') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  const reqUrl = new URL(request.url)
  const idParam = reqUrl.searchParams.get('id')
  const domainParam = reqUrl.searchParams.get('domain')
  const urlParam = reqUrl.searchParams.get('url')
  const refresh = reqUrl.searchParams.get('refresh') === '1'

  let authInfo = null
  const getAuthInfo = async () => {
    if (!authInfo) {
      authInfo = await isRequestAuthenticated(request, env)
    }
    return authInfo
  }

  // 刷新缓存必须已登录或拥有管理员权限，防止未授权缓存击穿
  if (refresh) {
    const auth = await getAuthInfo()
    if (!auth.isAdmin && !auth.user) {
      return new Response('Unauthorized', { status: 401 })
    }
  }

  let resolvedDomain = domainParam
  let resolvedUrl = urlParam

  // 支持按书签 ID 获取图标：若为私密书签或挂在私密分类下，未授权访问统一返回与“ID 不存在”完全一致的兜底图标，防枚举探测
  if (idParam !== null) {
    const websiteId = parseInt(idParam, 10)
    if (!Number.isInteger(websiteId) || websiteId <= 0 || !env.DB) {
      return defaultIconResponse(3600)
    }

    let website = null
    try {
      website = await env.DB.prepare(
        'SELECT id, url, category, user_id, is_public FROM websites WHERE id = ?'
      ).bind(websiteId).first()
    } catch {
      return defaultIconResponse(3600)
    }

    if (!website) {
      return defaultIconResponse(3600)
    }

    let isPrivateCategory = website.category === '私密' || website.category === '我的服务'
    if (!isPrivateCategory) {
      try {
        const catMeta = await env.DB.prepare(
          'SELECT is_public FROM categories WHERE name = ? AND is_public = 0 LIMIT 1'
        ).bind(website.category).first()
        if (catMeta) isPrivateCategory = true
      } catch {
        // categories 表尚未迁移时忽略
      }
    }

    const isPublicItem = website.is_public === 1 && !isPrivateCategory
    if (!isPublicItem) {
      const auth = await getAuthInfo()
      let allowed = auth.isAdmin || (auth.user && website.user_id === auth.user.userId)
      if (!allowed && auth.user && (website.user_id === null || website.user_id === undefined)) {
        try {
          const firstUser = await env.DB.prepare('SELECT id FROM users ORDER BY id ASC LIMIT 1').first()
          if (firstUser && firstUser.id === auth.user.userId) {
            allowed = true
          }
        } catch {
          // ignore
        }
      }
      if (!allowed) {
        return defaultIconResponse(3600)
      }
    }

    resolvedDomain = null
    resolvedUrl = website.url
  }

  const { hostname, origin, cacheKey } = parseTarget(resolvedDomain, resolvedUrl)

  // SSRF 防护：拦截内网、回环、元数据及保留地址
  if (!hostname || isBlockedHost(hostname)) {
    return defaultIconResponse(3600)
  }

  // 1. 如果不是强制刷新，且已绑定 R2，优先从 R2 缓存读取
  if (!refresh && env.NAV_IMAGES && cacheKey) {
    try {
      const cached = await env.NAV_IMAGES.get(cacheKey)
      if (cached) {
        const headers = new Headers()
        cached.writeHttpMetadata(headers)
        headers.set('etag', cached.httpEtag)
        headers.set('Cache-Control', 'public, max-age=2592000, immutable') // 缓存30天
        headers.set('Access-Control-Allow-Origin', '*')
        headers.set('X-Content-Type-Options', 'nosniff')
        const cachedType = (headers.get('Content-Type') || '').toLowerCase()
        if (cachedType.includes('svg')) {
          headers.set('Content-Security-Policy', "default-src 'none'; sandbox")
        }
        return new Response(cached.body, { headers })
      }
    } catch (e) {
      console.warn(`[Icon] R2 读取失败 (${hostname}):`, e.message)
    }
  }

  // 2. 优先从站点本身发现图标（解析 HTML <link rel="icon"> + 常见根目录图标），避免第三方源返回默认地球图标
  const htmlIcons = await discoverIconsFromHtml(origin)
  const candidateSources = [
    ...htmlIcons,
    `${origin}/favicon.svg`,
    `${origin}/favicon.png`,
    `${origin}/favicon.ico`,
    // 第三方兜底源
    `https://www.google.com/s2/favicons?domain=${hostname}&sz=128`,
    `https://icons.duckduckgo.com/ip3/${hostname}.ico`,
    `https://icon.horse/icon/${hostname}`
  ]

  let fetched = null
  for (const src of [...new Set(candidateSources)]) {
    fetched = await tryFetchImage(src)
    if (fetched) break
  }

  // 3. 如果成功抓取到图片，保存至 R2 并返回
  if (fetched) {
    if (env.NAV_IMAGES && cacheKey) {
      try {
        await env.NAV_IMAGES.put(cacheKey, fetched.buffer, {
          httpMetadata: {
            contentType: fetched.contentType
          },
          customMetadata: {
            domain: hostname,
            updatedAt: new Date().toISOString()
          }
        })
      } catch (e) {
        console.warn(`[Icon] R2 写入缓存失败 (${hostname}):`, e.message)
      }
    }

    const respHeaders = {
      'Content-Type': fetched.contentType,
      'Cache-Control': 'public, max-age=2592000, immutable',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff'
    }
    if (fetched.contentType.toLowerCase().includes('svg')) {
      respHeaders['Content-Security-Policy'] = "default-src 'none'; sandbox"
    }

    return new Response(fetched.buffer, {
      status: 200,
      headers: respHeaders
    })
  }

  // 4. 全部失败，返回默认 SVG（仅短缓存 1 小时，便于后续恢复）
  return defaultIconResponse(3600)
}
