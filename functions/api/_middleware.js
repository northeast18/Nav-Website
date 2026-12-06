/**
 * 公共鉴权中间件 - 安全加固版
 *
 * 功能：
 * 1. PBKDF2 密码哈希与常量时间比较
 * 2. HttpOnly Cookie + Bearer Token 双模会话管理
 * 3. 统一写操作与运维接口鉴权中间件（含防暴破限流）
 * 4. URL 协议校验与内网 SSRF 防护
 * 5. 统一响应格式与安全响应头
 */

export const SESSION_COOKIE_NAME = 'nav_session'

/**
 * 常量时间字符串比较（防止时序攻击）
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false
  }
  const encoder = new TextEncoder()
  const bytesA = encoder.encode(a)
  const bytesB = encoder.encode(b)
  const maxLen = Math.max(bytesA.length, bytesB.length)
  let diff = bytesA.length ^ bytesB.length
  for (let i = 0; i < maxLen; i++) {
    const byteA = i < bytesA.length ? bytesA[i] : 0
    const byteB = i < bytesB.length ? bytesB[i] : 0
    diff |= byteA ^ byteB
  }
  return diff === 0
}

// ============================================================================
// 密码哈希 - PBKDF2
// ============================================================================

/**
 * 使用 PBKDF2 哈希密码
 * @param {string} password - 明文密码
 * @param {Uint8Array|null} salt - 盐值（可选，null 时自动生成）
 * @returns {Promise<string>} 格式：saltHex:hashHex
 */
export async function hashPassword(password, salt = null) {
  // 生成随机 salt（16 字节）
  if (!salt) {
    salt = crypto.getRandomValues(new Uint8Array(16))
  }

  // 将密码编码
  const encoder = new TextEncoder()
  const passwordBuffer = encoder.encode(password)

  // 使用 PBKDF2 派生密钥
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    passwordBuffer,
    'PBKDF2',
    false,
    ['deriveBits']
  )

  // 100,000 次迭代（2024年推荐值）
  const iterations = 100000
  const hashBuffer = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: iterations,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  )

  // 返回格式：salt:hash（都使用 hex 编码）
  const saltHex = Array.from(salt).map(b => b.toString(16).padStart(2, '0')).join('')
  const hashHex = Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0')).join('')

  return `${saltHex}:${hashHex}`
}

/**
 * 验证密码
 * @param {string} password - 明文密码
 * @param {string} storedHash - 存储的哈希（格式：saltHex:hashHex）
 * @returns {Promise<boolean>} 是否匹配
 */
export async function verifyPassword(password, storedHash) {
  try {
    const [saltHex, hashHex] = storedHash.split(':')

    // 如果没有 salt，说明是旧格式（SHA-256）
    if (!saltHex || !hashHex) {
      // 旧格式验证
      const encoder = new TextEncoder()
      const data = encoder.encode(password)
      const hashBuffer = await crypto.subtle.digest('SHA-256', data)
      const hashArray = Array.from(new Uint8Array(hashBuffer))
      const computedHash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
      return timingSafeEqual(computedHash, storedHash)
    }

    // 新格式验证（PBKDF2）
    const salt = new Uint8Array(saltHex.match(/.{2}/g).map(b => parseInt(b, 16)))
    const computedHash = await hashPassword(password, salt)
    return timingSafeEqual(computedHash, storedHash)
  } catch (error) {
    console.error('密码验证错误:', error)
    return false
  }
}

/**
 * 检查是否为旧格式哈希（SHA-256）
 * @param {string} hash - 存储的哈希
 * @returns {boolean} 是否为旧格式
 */
export function isOldHashFormat(hash) {
  return !hash.includes(':')
}

// ============================================================================
// 旧版密码哈希（用于迁移）
// ============================================================================

/**
 * 旧版密码哈希（SHA-256，仅用于兼容）
 * @deprecated 仅用于迁移期间验证旧密码
 */
export async function hashPasswordOld(password) {
  const encoder = new TextEncoder()
  const data = encoder.encode(password)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

// ============================================================================
// Token 和会话管理
// ============================================================================

/**
 * 生成安全随机会话令牌（32 字节 = 256 位）
 * @returns {Promise<string>} 64 字符的 hex 字符串
 */
export async function generateSessionToken() {
  const randomBytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(randomBytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
}

/**
 * 计算令牌哈希（用于存储）
 * @param {string} token - 明文令牌
 * @returns {Promise<string>} SHA-256 哈希
 */
export async function hashToken(token) {
  const encoder = new TextEncoder()
  const data = encoder.encode(token)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

/**
 * 创建会话
 * @param {object} env - Cloudflare 环境对象
 * @param {number} userId - 用户 ID
 * @param {number} days - 有效天数（默认 30 天）
 * @returns {Promise<string>} 明文会话令牌
 */
export async function createSession(env, userId, days = 30) {
  const token = await generateSessionToken()
  const tokenHash = await hashToken(token)

  // 计算过期时间
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + days)

  // 存储会话
  await env.DB.prepare(`
    INSERT INTO sessions (user_id, token_hash, expires_at)
    VALUES (?, ?, ?)
  `).bind(userId, tokenHash, expiresAt.toISOString()).run()

  console.log(`✓ 为用户 ${userId} 创建会话，过期时间：${expiresAt.toISOString()}`)

  return token
}

/**
 * 验证会话并返回用户信息
 * @param {object} env - Cloudflare 环境对象
 * @param {string} token - 明文会话令牌
 * @returns {Promise<object|null>} 用户信息或 null
 */
export async function validateSession(env, token) {
  try {
    const tokenHash = await hashToken(token)

    const session = await env.DB.prepare(`
      SELECT s.user_id, s.expires_at, u.id, u.username
      FROM sessions s
      JOIN users u ON s.user_id = u.id
      WHERE s.token_hash = ?
        AND s.expires_at > datetime('now')
      ORDER BY s.last_used_at DESC
      LIMIT 1
    `).bind(tokenHash).first()

    if (!session) {
      return null
    }

    // 更新最后使用时间
    await env.DB.prepare(`
      UPDATE sessions SET last_used_at = datetime('now')
      WHERE token_hash = ?
    `).bind(tokenHash).run()

    return {
      id: session.id,
      userId: session.user_id,
      username: session.username,
      expiresAt: session.expires_at
    }
  } catch (error) {
    console.error('会话验证错误:', error)
    return null
  }
}

/**
 * 撤销会话（登出）
 * @param {object} env - Cloudflare 环境对象
 * @param {string} token - 明文会话令牌
 * @returns {Promise<boolean>} 是否成功
 */
export async function revokeSession(env, token) {
  try {
    const tokenHash = await hashToken(token)

    const result = await env.DB.prepare(`
      DELETE FROM sessions WHERE token_hash = ?
    `).bind(tokenHash).run()

    return result.success && (result.meta.changes || 0) > 0
  } catch (error) {
    console.error('撤销会话错误:', error)
    return false
  }
}

/**
 * 撤销用户的所有会话
 * @param {object} env - Cloudflare 环境对象
 * @param {number} userId - 用户 ID
 * @returns {Promise<boolean>} 是否成功
 */
export async function revokeAllUserSessions(env, userId) {
  try {
    await env.DB.prepare(`
      DELETE FROM sessions WHERE user_id = ?
    `).bind(userId).run()

    return true
  } catch (error) {
    console.error('撤销所有会话错误:', error)
    return false
  }
}

/**
 * 清理过期会话
 * @param {object} env - Cloudflare 环境对象
 * @returns {Promise<number>} 清理的会话数
 */
export async function cleanExpiredSessions(env) {
  try {
    const result = await env.DB.prepare(`
      DELETE FROM sessions WHERE expires_at <= datetime('now')
    `).run()

    const count = result.meta.changes || 0
    if (count > 0) {
      console.log(`✓ 清理了 ${count} 个过期会话`)
    }

    return count
  } catch (error) {
    console.error('清理过期会话错误:', error)
    return 0
  }
}

// ============================================================================
// 防暴力破解 (Rate Limiting)
// ============================================================================

/**
 * 获取客户端真实 IP
 * @param {Request} request - HTTP 请求对象
 * @returns {string} IP 地址
 */
export function getClientIp(request) {
  return request.headers.get('CF-Connecting-IP') || 
         request.headers.get('X-Forwarded-For') || 
         'unknown-ip'
}

/**
 * 检查 IP 是否被锁定
 * @param {object} env - Cloudflare 环境对象
 * @param {string} ip - 客户端 IP
 * @param {string} action - 操作类型 ('login', 'private', 'admin')
 * @returns {Promise<boolean>} 是否被锁定
 */
export async function checkRateLimit(env, ip, action) {
  try {
    const record = await env.DB.prepare(`
      SELECT locked_until FROM rate_limits 
      WHERE ip_address = ? AND action = ?
    `).bind(ip, action).first()

    if (!record || !record.locked_until) return false

    // 如果锁定时间大于当前时间，则说明还在锁定中
    return new Date(record.locked_until) > new Date()
  } catch (error) {
    console.error(`检查频率限制错误 (${ip}, ${action}):`, error)
    return false // 发生错误时放行，避免阻断正常使用
  }
}

/**
 * 记录失败尝试并检查是否需要锁定
 * @param {object} env - Cloudflare 环境对象
 * @param {string} ip - 客户端 IP
 * @param {string} action - 操作类型 ('login', 'private', 'admin')
 * @param {number} maxAttempts - 最大失败次数 (默认 5)
 * @param {number} lockMinutes - 锁定分钟数 (默认 15)
 * @returns {Promise<void>}
 */
export async function recordFailedAttempt(env, ip, action, maxAttempts = 5, lockMinutes = 15) {
  try {
    // 获取当前记录
    const record = await env.DB.prepare(`
      SELECT failed_attempts, locked_until FROM rate_limits 
      WHERE ip_address = ? AND action = ?
    `).bind(ip, action).first()

    const now = new Date()

    if (!record) {
      // 首次失败
      await env.DB.prepare(`
        INSERT INTO rate_limits (ip_address, action, failed_attempts)
        VALUES (?, ?, 1)
      `).bind(ip, action).run()
      return
    }

    // 如果之前被锁定且已过期，重置为1次失败
    if (record.locked_until && new Date(record.locked_until) <= now) {
      await env.DB.prepare(`
        UPDATE rate_limits 
        SET failed_attempts = 1, locked_until = NULL, updated_at = datetime('now')
        WHERE ip_address = ? AND action = ?
      `).bind(ip, action).run()
      return
    }

    // 增加失败次数
    const newAttempts = record.failed_attempts + 1
    
    // 判断是否需要锁定
    if (newAttempts >= maxAttempts) {
      const lockUntil = new Date(now.getTime() + lockMinutes * 60000)
      await env.DB.prepare(`
        UPDATE rate_limits 
        SET failed_attempts = ?, locked_until = ?, updated_at = datetime('now')
        WHERE ip_address = ? AND action = ?
      `).bind(newAttempts, lockUntil.toISOString(), ip, action).run()
      console.log(`[RateLimit] IP ${ip} 被锁定 (${action}) until ${lockUntil.toISOString()}`)
    } else {
      await env.DB.prepare(`
        UPDATE rate_limits 
        SET failed_attempts = ?, updated_at = datetime('now')
        WHERE ip_address = ? AND action = ?
      `).bind(newAttempts, ip, action).run()
    }
  } catch (error) {
    console.error(`记录失败尝试错误 (${ip}, ${action}):`, error)
  }
}

/**
 * 成功后清除失败记录
 * @param {object} env - Cloudflare 环境对象
 * @param {string} ip - 客户端 IP
 * @param {string} action - 操作类型 ('login', 'private', 'admin')
 * @returns {Promise<void>}
 */
export async function clearFailedAttempts(env, ip, action) {
  try {
    await env.DB.prepare(`
      DELETE FROM rate_limits 
      WHERE ip_address = ? AND action = ?
    `).bind(ip, action).run()
  } catch (error) {
    console.error(`清除失败记录错误 (${ip}, ${action}):`, error)
  }
}

// ============================================================================
// Cookie 与请求鉴权
// ============================================================================

/**
 * 解析请求中的 Cookie
 * @param {Request} request
 * @returns {Record<string, string>}
 */
export function parseCookies(request) {
  const cookieHeader = request.headers.get('Cookie') || ''
  const cookies = {}
  if (!cookieHeader) return cookies

  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const name = part.slice(0, idx).trim()
    const value = part.slice(idx + 1).trim()
    if (!name) continue
    try {
      cookies[name] = decodeURIComponent(value)
    } catch {
      cookies[name] = value
    }
  }
  return cookies
}

/**
 * 判断请求是否处于 HTTPS 环境
 * @param {Request} request
 * @returns {boolean}
 */
function isHttpsRequest(request) {
  try {
    return new URL(request.url).protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * 构造 HttpOnly 会话 Set-Cookie 头值
 * @param {string} token
 * @param {number} maxAgeSeconds
 * @param {Request} request
 * @returns {string}
 */
export function buildSessionCookie(token, maxAgeSeconds = 30 * 86400, request = null) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`
  ]
  if (request && isHttpsRequest(request)) {
    parts.push('Secure')
  }
  return parts.join('; ')
}

/**
 * 构造清除会话 Cookie 的 Set-Cookie 头值
 * @param {Request} request
 * @returns {string}
 */
export function buildClearSessionCookie(request = null) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ]
  if (request && isHttpsRequest(request)) {
    parts.push('Secure')
  }
  return parts.join('; ')
}

/**
 * 提取请求中的 Bearer Token（不读取 Cookie）
 * @param {Request} request
 * @returns {string|null}
 */
export function extractBearerToken(request) {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null
  }
  const token = authHeader.substring(7).trim()
  return token || null
}

/**
 * 从请求中提取并验证会话（优先 Bearer Token，回退 HttpOnly Cookie）
 * @param {Request} request - HTTP 请求对象
 * @param {object} env - Cloudflare 环境对象
 * @returns {Promise<object|null>} 用户信息或 null
 */
export async function authenticateRequest(request, env) {
  const bearerToken = extractBearerToken(request)
  if (bearerToken) {
    const session = await validateSession(env, bearerToken)
    if (session) return session
  }

  const cookies = parseCookies(request)
  const cookieToken = cookies[SESSION_COOKIE_NAME]
  if (cookieToken && cookieToken !== bearerToken) {
    const session = await validateSession(env, cookieToken)
    if (session) return session
  }

  return null
}

/**
 * 从请求中提取 token（优先 Bearer，回退 Cookie，不验证）
 * @param {Request} request - HTTP 请求对象
 * @returns {string|null} token 或 null
 */
export function extractTokenFromRequest(request) {
  const bearerToken = extractBearerToken(request)
  if (bearerToken) return bearerToken

  const cookies = parseCookies(request)
  return cookies[SESSION_COOKIE_NAME] || null
}

/**
 * 统一写操作鉴权（支持管理员密码、User Bearer Token 与 HttpOnly Cookie）
 * @param {Request} request
 * @param {object} env
 * @param {object} options
 * @returns {Promise<{authorized: boolean, isAdmin?: boolean, currentUser?: object|null, response?: Response}>}
 */
export async function authorizeWriteRequest(request, env, options = {}) {
  const {
    allowUser = true,
    allowAdmin = true,
    rateLimitAction = 'admin'
  } = options

  const clientIp = getClientIp(request)
  const isLocked = await checkRateLimit(env, clientIp, rateLimitAction)
  if (isLocked) {
    return {
      authorized: false,
      response: jsonResponse({
        error: '尝试次数过多，请15分钟后再试',
        locked: true
      }, 429)
    }
  }

  const bearerToken = extractBearerToken(request)
  let isAdmin = false
  let currentUser = null

  if (allowAdmin && bearerToken) {
    const correctAdminPassword = await getAdminPassword(env)
    if (correctAdminPassword && timingSafeEqual(bearerToken, correctAdminPassword)) {
      isAdmin = true
    }
  }

  if (!isAdmin && allowUser) {
    currentUser = await authenticateRequest(request, env)
  }

  if (!isAdmin && !currentUser) {
    await recordFailedAttempt(env, clientIp, rateLimitAction)
    return {
      authorized: false,
      response: unauthorizedResponse(
        allowUser ? '您需要提供正确的管理员密码或登录账号后才能执行此操作' : '需要管理员密码授权'
      )
    }
  }

  await clearFailedAttempts(env, clientIp, rateLimitAction)
  return {
    authorized: true,
    isAdmin,
    currentUser
  }
}

/**
 * 运维 / 初始化 / 调试接口鉴权（Fail-Closed）
 * @param {Request} request
 * @param {object} env
 * @returns {Promise<{authorized: boolean, response?: Response}>}
 */
export async function authorizeMaintenanceRequest(request, env) {
  const clientIp = getClientIp(request)
  const isLocked = await checkRateLimit(env, clientIp, 'maintenance')
  if (isLocked) {
    return {
      authorized: false,
      response: jsonResponse({
        error: '尝试次数过多，请15分钟后再试',
        locked: true
      }, 429)
    }
  }

  const setupToken = env.SETUP_TOKEN ? String(env.SETUP_TOKEN) : null
  const adminPassword = await getAdminPassword(env)

  if (!setupToken && !adminPassword) {
    return {
      authorized: false,
      response: jsonResponse({
        error: '服务器未配置 SETUP_TOKEN 或 ADMIN_PASSWORD，运维接口已禁用'
      }, 503)
    }
  }

  const headerSetupToken = request.headers.get('X-Setup-Token')
  const bearerToken = extractBearerToken(request)
  const provided = (headerSetupToken || bearerToken || '').trim()

  const matchesSetup = !!(provided && setupToken && timingSafeEqual(provided, setupToken))
  const matchesAdmin = !!(provided && adminPassword && timingSafeEqual(provided, adminPassword))

  if (!matchesSetup && !matchesAdmin) {
    await recordFailedAttempt(env, clientIp, 'maintenance')
    return {
      authorized: false,
      response: unauthorizedResponse('运维接口未授权：请提供有效的 SETUP_TOKEN 或管理员密码')
    }
  }

  await clearFailedAttempts(env, clientIp, 'maintenance')
  return { authorized: true }
}

// ============================================================================
// URL 与 SSRF 防护
// ============================================================================

/**
 * 验证 URL 是否为安全的 http / https 链接
 * @param {string} rawUrl
 * @returns {boolean}
 */
export function isSafeHttpUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false
  const trimmed = rawUrl.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * 检查 IPv4 四段数字是否处于内网/保留段
 * @param {number[]} octets
 * @returns {boolean}
 */
function isPrivateOrReservedIpv4(octets) {
  if (octets.length !== 4 || octets.some(n => Number.isNaN(n) || n < 0 || n > 255)) {
    return true
  }
  const [a, b] = octets
  if (a === 0) return true // 0.0.0.0/8
  if (a === 10) return true // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true // 100.64.0.0/10 CGNAT
  if (a === 127) return true // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true // 172.16.0.0/12
  if (a === 192 && b === 168) return true // 192.168.0.0/16
  if (a === 192 && b === 0 && octets[2] === 0) return true // 192.0.0.0/24
  if (a === 192 && b === 0 && octets[2] === 2) return true // 192.0.2.0/24 TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true // 198.18.0.0/15 benchmark
  if (a >= 224) return true // 224.0.0.0/4 multicast & 240.0.0.0/4 reserved
  return false
}

/**
 * 检查主机名是否为内网/回环/元数据/保留地址（防 SSRF）
 * @param {string} hostname
 * @returns {boolean}
 */
export function isBlockedHost(hostname) {
  if (typeof hostname !== 'string') return true
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '')
  if (!host) return true

  // 常见本地及内部保留域名
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    return true
  }

  // IPv6 检查
  if (host.includes(':')) {
    if (host === '::' || host === '::1' || host === '0:0:0:0:0:0:0:1' || host === '0:0:0:0:0:0:0:0') {
      return true
    }
    const firstHextet = host.split(':')[0]
    // fc00::/7 (fc00..fdff) 唯一本地地址, fe80::/10 (fe80..febf) 链路本地, ff00::/8 组播
    if (
      /^fc[0-9a-f]{2}$/.test(firstHextet) ||
      /^fd[0-9a-f]{2}$/.test(firstHextet) ||
      /^fe[89ab][0-9a-f]$/.test(firstHextet) ||
      /^ff[0-9a-f]{2}$/.test(firstHextet)
    ) {
      return true
    }
    // ::ffff:a.b.c.d IPv4 映射地址
    if (host.startsWith('::ffff:')) {
      const mapped = host.slice(7)
      if (/^\d+\.\d+\.\d+\.\d+$/.test(mapped)) {
        return isPrivateOrReservedIpv4(mapped.split('.').map(n => parseInt(n, 10)))
      }
      // 十六进制压缩形式 ::ffff:7f00:1 等全部保守拦截
      return true
    }
    return false
  }

  // 拦截纯整数、十六进制、八进制或非标准段数的伪装 IPv4（如 2130706433, 0x7f000001, 0177.0.0.1）
  const parts = host.split('.')
  const allNumericLike = parts.every(p => /^(0x[0-9a-f]+|0[0-7]*|[0-9]+)$/i.test(p))
  if (allNumericLike) {
    if (parts.length !== 4) {
      return true
    }
    // 禁止八进制(前导0且长度>1)或十六进制段
    if (parts.some(p => /^0x/i.test(p) || (p.length > 1 && p.startsWith('0')))) {
      return true
    }
    return isPrivateOrReservedIpv4(parts.map(n => parseInt(n, 10)))
  }

  return false
}

// ============================================================================
// 响应格式
// ============================================================================

/**
 * 返回 JSON 响应
 * @param {object} data - 响应数据
 * @param {number} status - HTTP 状态码
 * @param {Headers|Record<string, string>} extraHeaders - 额外响应头
 * @returns {Response} Response 对象
 */
export function jsonResponse(data, status = 200, extraHeaders = {}) {
  const headers = new Headers({
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'X-Content-Type-Options': 'nosniff'
  })

  if (extraHeaders instanceof Headers) {
    extraHeaders.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') {
        headers.append('Set-Cookie', value)
      } else {
        headers.set(key, value)
      }
    })
  } else if (extraHeaders && typeof extraHeaders === 'object') {
    for (const [key, value] of Object.entries(extraHeaders)) {
      if (value === undefined || value === null) continue
      if (key.toLowerCase() === 'set-cookie') {
        headers.append('Set-Cookie', value)
      } else {
        headers.set(key, value)
      }
    }
  }

  return new Response(JSON.stringify(data), {
    status,
    headers
  })
}

/**
 * 返回未授权响应
 * @param {string} message - 错误消息
 * @returns {Response} 401 Response 对象
 */
export function unauthorizedResponse(message = '未授权，请先登录') {
  return jsonResponse({ error: message }, 401)
}

/**
 * 返回禁止访问响应
 * @param {string} message - 错误消息
 * @returns {Response} 403 Response 对象
 */
export function forbiddenResponse(message = '权限不足') {
  return jsonResponse({ error: message }, 403)
}

/**
 * 返回错误响应
 * @param {string} message - 错误消息
 * @param {number} status - HTTP 状态码
 * @returns {Response} Response 对象
 */
export function errorResponse(message, status = 500) {
  return jsonResponse({ error: message }, status)
}

// ============================================================================
// CORS 处理
// ============================================================================

/**
 * 返回 CORS 预检响应
 * @param {string[]} methods - 允许的 HTTP 方法
 * @returns {Response} CORS 预检响应
 */
export function corsOptionsResponse(methods = ['GET', 'POST', 'OPTIONS']) {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': methods.join(', '),
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Setup-Token',
      'Access-Control-Max-Age': '86400' // 24 小时
    }
  })
}

// ============================================================================
// 密码获取（支持 KV 动态修改）
// ============================================================================

/**
 * 获取管理员密码（优先从 KV 读取，否则用环境变量）
 * @param {object} env - Cloudflare 环境对象
 * @returns {Promise<string|null>} 管理员密码
 */
export async function getAdminPassword(env) {
  try {
    if (env.NAV_KV) {
      const kvPassword = await env.NAV_KV.get('admin_password')
      if (kvPassword) return kvPassword
    }
  } catch (e) {
    console.error('读取 KV 管理员密码失败:', e)
  }
  return env.ADMIN_PASSWORD || null
}

/**
 * 获取隐私密码（优先从 KV 读取，否则用环境变量）
 * @param {object} env - Cloudflare 环境对象
 * @returns {Promise<string|null>} 隐私密码
 */
export async function getPrivatePassword(env) {
  try {
    if (env.NAV_KV) {
      const kvPassword = await env.NAV_KV.get('private_password')
      if (kvPassword) return kvPassword
    }
  } catch (e) {
    console.error('读取 KV 隐私密码失败:', e)
  }
  return env.PRIVATE_PASSWORD || null
}
