// Background Service Worker

// dashboardicons 图标映射表（仅用于精确匹配已知服务）
const DASHBOARD_ICON_MAP = {
  // 常用网站
  'github': 'github',
  'gitlab': 'gitlab',
  'bitbucket': 'bitbucket',
  'youtube': 'youtube',
  'twitter': 'twitter',
  'x.com': 'twitter',
  'facebook': 'facebook',
  'instagram': 'instagram',
  'reddit': 'reddit',
  'discord': 'discord',
  'slack': 'slack',
  'notion': 'notion',
  'figma': 'figma',
  'spotify': 'spotify',
  'netflix': 'netflix',
  'amazon': 'amazon',
  'stackoverflow': 'stackoverflow',
  'medium': 'medium',
  'zhihu': 'zhihu',
  'bilibili': 'bilibili',
  'douyin': 'douyin',
  'juejin': 'juejin',

  // 云服务
  'cloudflare': 'cloudflare',
  'vercel': 'vercel',
  'heroku': 'heroku',
  'digitalocean': 'digitalocean',
  'aws': 'aws',
  'azure': 'azure',
  'google': 'google',
  'microsoft': 'microsoft',
  'apple': 'apple',

  // 开发工具
  'docker': 'docker',
  'kubernetes': 'kubernetes',
  'vuejs': 'vue-js',
  'reactjs': 'react',
  'nextjs': 'nextjs',
  'tailwindcss': 'tailwindcss',

  // AI 工具
  'deepseek': 'deepseek',
  'openai': 'openai',
  'anthropic': 'anthropic',
  'claude': 'claude',
  'chatgpt': 'chatgpt',
  'siliconflow': 'siliconflow',
  'perplexity': 'perplexity',
  'cursor': 'cursor',

  // 浏览器
  'brave': 'brave',
  'chrome': 'google-chrome',
  'firefox': 'firefox',
  'safari': 'safari',
  'edge': 'microsoft-edge',

  // 密码管理
  '1password': '1password',
  'bitwarden': 'bitwarden',

  // 监控
  'sentry': 'sentry',
  'grafana': 'grafana',

  // CI/CD
  'jenkins': 'jenkins',
  'circleci': 'circleci',

  // 部署平台
  'render': 'render',
  'supabase': 'supabase',

  // 数据库
  'mongodb': 'mongodb',
  'redis': 'redis',
  'postgresql': 'postgresql',
  'mysql': 'mysql',

  // ORM
  'prisma': 'prisma',

  // 服务器
  'nginx': 'nginx',
  'apache': 'apache',

  // 自托管
  'portainer': 'portainer',
  'uptime-kuma': 'uptime-kuma',
  'dozzle': 'dozzle',
  'gotify': 'gotify',
  'searxng': 'searxng',
  'adguard': 'adguard',
  'stirling-pdf': 'stirling-pdf',

  // 下载
  'qbittorrent': 'qbittorrent',

  // 媒体
  'immich': 'immich',
  'jellyfin': 'jellyfin',
  'plex': 'plex',
  'emby': 'emby',

  // 文件管理
  'filebrowser': 'filebrowser',
  'it-tools': 'it-tools',
  'alist': 'alist',

  // 自动化
  'n8n': 'n8n',
  'homeassistant': 'home-assistant',

  // 网络
  'tailscale': 'tailscale',
}

/**
 * 从 URL 中提取域名
 */
function extractHostname(url) {
  try {
    if (!url.startsWith('http')) url = 'https://' + url
    const hostname = new URL(url).hostname
    return hostname.replace(/^www\./, '')
  } catch (e) {
    return ''
  }
}

/**
 * 查找 dashboardicons 图标
 */
function findDashboardIcon(url) {
  const hostname = extractHostname(url).toLowerCase()
  if (!hostname) return null

  // 1. 精确匹配完整域名
  if (DASHBOARD_ICON_MAP[hostname]) {
    return DASHBOARD_ICON_MAP[hostname]
  }

  // 2. 精确匹配主域名（如 huggingface.co -> huggingface）
  const parts = hostname.split('.')
  if (parts.length >= 2) {
    const mainPart = parts[0]
    if (DASHBOARD_ICON_MAP[mainPart]) {
      return DASHBOARD_ICON_MAP[mainPart]
    }
  }

  // 3. 部分匹配，但要排除一些特殊情况（比如 gemini.google.com 不能匹配成 google）
  for (const [key, value] of Object.entries(DASHBOARD_ICON_MAP)) {
    if (hostname.includes(key) || key.includes(hostname)) {
      if (key === 'google' && hostname.includes('gemini')) {
        return 'gemini'
      }
      return value
    }
  }

  return null
}

/**
 * 获取网站原生 favicon
 * 优先使用 /favicon.ico
 */
function getNativeFavicon(url) {
  const hostname = extractHostname(url)
  if (!hostname) return null

  // 优先使用网站的原生 favicon
  return `https://${hostname}/favicon.ico`
}

/**
 * 获取网站图标 URL
 */
function getIconUrl(url, iconUrl = '', tabFavIconUrl = '') {
  // 1. 优先用手动填的链接
  if (iconUrl) return iconUrl

  // 2. 尝试 dashboardicons 本地图标（已知常见服务的高清 SVG）
  const dashboardIconName = findDashboardIcon(url)
  if (dashboardIconName) {
    return `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/${dashboardIconName}.svg`
  }

  // 3. 优先使用浏览器标签页已真实加载的 favIconUrl（支持 SVG/PNG/自定义路径/自托管/内网端口）
  if (tabFavIconUrl && (/^https?:\/\//i.test(tabFavIconUrl) || /^data:image\//i.test(tabFavIconUrl))) {
    return tabFavIconUrl
  }

  const hostname = extractHostname(url)
  if (!hostname) return ''

  let parsedOrigin = `https://${hostname}`
  let hasCustomPort = false
  try {
    const normalized = /^https?:\/\//i.test(url) ? url : `https://${url}`
    const parsed = new URL(normalized)
    parsedOrigin = parsed.origin
    hasCustomPort = Boolean(parsed.port)
  } catch (e) {
    // ignore
  }

  // 判断是否是内网 IP 或 localhost
  const isLocal = /^(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/.test(hostname)

  if (isLocal) {
    // 4a. 内网地址直接使用保留协议与端口的原生 favicon
    return `${parsedOrigin}/favicon.ico`
  } else if (hasCustomPort) {
    // 4b. 带自定义端口的公网地址携带完整 origin 给服务端解析
    return `/api/icon?domain=${hostname}&url=${encodeURIComponent(parsedOrigin)}`
  } else {
    // 4c. 公网地址使用服务端的 /api/icon 接口
    return `/api/icon?domain=${hostname}`
  }
}

// 默认降级分类列表
const FALLBACK_CATEGORIES = [
  { id: 'AI工具', name: 'AI工具' },
  { id: '云服务', name: '云服务' },
  { id: '常用网站', name: '常用网站' },
  { id: '开发工具', name: '开发工具' },
  { id: '云存储', name: '云存储' },
  { id: '互联网工具', name: '互联网工具' },
  { id: '域名', name: '域名' },
  { id: '邮箱', name: '邮箱' },
  { id: '资源', name: '资源' },
  { id: '娱乐', name: '娱乐' },
  { id: '我的服务', name: '我的服务' },
  { id: '私密', name: '私密' }
]

let menuUpdateInFlight = null
let lastCategoryRefreshAt = 0
const CATEGORY_REFRESH_THROTTLE_MS = 15000

/**
 * 从服务端拉取与网页端一致的分类列表（含私有分类和自定义排序）
 */
function normalizeApiUrl(url) {
  return typeof url === 'string' ? url.trim().replace(/\/+$/, '') : ''
}

function safeCreateContextMenu(options) {
  chrome.contextMenus.create(options, () => {
    // 读取并忽略 runtime.lastError，防止并发或重复 ID 抛出未捕获异常
    void chrome.runtime.lastError
  })
}

async function fetchSyncedCategories() {
  const { apiUrl: rawApiUrl, userToken } = await chrome.storage.local.get(['apiUrl', 'userToken'])
  const apiUrl = normalizeApiUrl(rawApiUrl)
  if (!apiUrl) {
    return FALLBACK_CATEGORIES
  }

  const headers = {}
  if (userToken) {
    headers['Authorization'] = `Bearer ${userToken}`
  }

  try {
    const [websitesRes, syncRes] = await Promise.all([
      fetch(`${apiUrl}/api/websites/read`, { headers, cache: 'no-store' }),
      userToken
        ? fetch(`${apiUrl}/api/sync/read`, { headers, cache: 'no-store' }).catch(() => null)
        : Promise.resolve(null)
    ])

    if (!websitesRes.ok) {
      throw new Error(`HTTP ${websitesRes.status}`)
    }

    const websitesData = await websitesRes.json()
    let categoryOrder = []
    if (syncRes && syncRes.ok) {
      const syncData = await syncRes.json()
      if (Array.isArray(syncData.categoryOrder)) {
        categoryOrder = syncData.categoryOrder
      }
    }

    const rawCategories = Array.isArray(websitesData.navItems)
      ? [...new Set(websitesData.navItems.map(group => group.category).filter(Boolean))]
      : []

    if (rawCategories.length === 0) {
      return FALLBACK_CATEGORIES
    }

    // 过滤掉友情链接（与网页端主分类栏一致），并在已登录时确保包含「私密」
    const hasFriendLinks = rawCategories.includes('友情链接')
    const mainCategories = rawCategories.filter(cat => cat !== '友情链接')
    if (userToken && !mainCategories.includes('私密')) {
      mainCategories.push('私密')
    }

    // 按照网页端的 categoryOrder 排序
    let sortedCategories = mainCategories
    if (categoryOrder.length > 0) {
      const orderSet = new Set(categoryOrder)
      const ordered = categoryOrder.filter(cat => mainCategories.includes(cat))
      const remaining = mainCategories.filter(cat => !orderSet.has(cat))
      sortedCategories = [...ordered, ...remaining]
    }

    const result = sortedCategories.map(cat => ({
      id: cat,
      name: cat === '私密' ? '🔒 私密' : cat
    }))

    if (hasFriendLinks) {
      result.push({ id: '友情链接', name: '友情链接 ⭐', isFriendLink: true })
    }

    // 缓存到本地，便于 Popup 打开时立即渲染
    chrome.storage.local.set({ cachedCategories: result }).catch(() => {})

    return result
  } catch (error) {
    console.error('获取分类失败:', error)
    return FALLBACK_CATEGORIES
  }
}

// 获取动态分类列表并更新右键菜单（串行化防止并发冲突）
async function updateContextMenus() {
  if (menuUpdateInFlight) {
    return menuUpdateInFlight
  }

  menuUpdateInFlight = (async () => {
    try {
      const categories = await fetchSyncedCategories()
      lastCategoryRefreshAt = Date.now()

      await new Promise((resolve) => {
        chrome.contextMenus.removeAll(() => {
          void chrome.runtime.lastError

          safeCreateContextMenu({
            id: 'saveToNav',
            title: '📌 收藏到导航网站',
            contexts: ['page', 'link']
          })

          safeCreateContextMenu({
            id: 'quickSave',
            parentId: 'saveToNav',
            title: '⚡ 快速收藏（默认分类）',
            contexts: ['page', 'link']
          })

          safeCreateContextMenu({
            id: 'separator',
            parentId: 'saveToNav',
            type: 'separator',
            contexts: ['page', 'link']
          })

          const mainCats = categories.filter(c => !c.isFriendLink)
          const friendCats = categories.filter(c => c.isFriendLink)

          mainCats.forEach(category => {
            safeCreateContextMenu({
              id: 'category-' + category.id,
              parentId: 'saveToNav',
              title: category.name,
              contexts: ['page', 'link']
            })
          })

          if (friendCats.length > 0) {
            safeCreateContextMenu({
              id: 'separator-friend',
              parentId: 'saveToNav',
              type: 'separator',
              contexts: ['page', 'link']
            })
            friendCats.forEach(category => {
              safeCreateContextMenu({
                id: 'category-' + category.id,
                parentId: 'saveToNav',
                title: category.name,
                contexts: ['page', 'link']
              })
            })
          }

          resolve()
        })
      })
      return categories
    } finally {
      menuUpdateInFlight = null
    }
  })()

  return menuUpdateInFlight
}

function scheduleThrottledCategoryRefresh() {
  if (Date.now() - lastCategoryRefreshAt >= CATEGORY_REFRESH_THROTTLE_MS) {
    updateContextMenus()
  }
}

// 扩展安装和启动时初始化
chrome.runtime.onInstalled.addListener(() => {
  updateContextMenus()
  chrome.alarms.create('refreshCategoriesAlarm', { periodInMinutes: 1 })
  console.log('导航网站收藏助手已安装')
})

chrome.runtime.onStartup.addListener(() => {
  updateContextMenus()
  chrome.alarms.create('refreshCategoriesAlarm', { periodInMinutes: 1 })
})

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'refreshCategoriesAlarm') {
    updateContextMenus()
  }
})

// 切换标签页或窗口聚焦时自动同步分类（带节流）
chrome.tabs.onActivated.addListener(() => {
  scheduleThrottledCategoryRefresh()
})

chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId !== chrome.windows.WINDOW_ID_NONE) {
    scheduleThrottledCategoryRefresh()
  }
})

// 当 API URL 或登录状态变动时立即更新菜单
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local' && (changes.apiUrl || changes.userToken)) {
    updateContextMenus()
  }
})

// 监听右键菜单点击
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const url = info.linkUrl || info.pageUrl || tab?.url || ''
  const title = info.linkUrl ? (info.selectionText || '') : (tab?.title || '')
  const favIconUrl = info.linkUrl ? '' : (tab?.favIconUrl || '')

  // 快速收藏
  if (info.menuItemId === 'quickSave') {
    await saveWebsiteToApi({ url, title, favIconUrl, tabId: tab?.id })
    return
  }

  // 分类收藏
  if (typeof info.menuItemId === 'string' && info.menuItemId.startsWith('category-')) {
    const category = info.menuItemId.replace('category-', '')
    await saveWebsiteToApi({ url, title, favIconUrl, category, tabId: tab?.id })
    return
  }
})

// 监听来自 popup / options 的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'quickSave') {
    const tabId = request.tabId ?? sender.tab?.id
    saveWebsiteToApi({
      url: request.url,
      title: request.title,
      favIconUrl: request.favIconUrl || '',
      category: request.category,
      tabId
    })
      .then(sendResponse)
      .catch((error) => sendResponse({ success: false, error: error.message }))
    return true
  }
  if (request.action === 'customSave') {
    const tabId = request.tabId ?? sender.tab?.id
    saveWebsiteToApi({
      url: request.url,
      title: request.title,
      iconUrl: request.iconUrl,
      favIconUrl: request.favIconUrl || '',
      category: request.category,
      tabId
    })
      .then(sendResponse)
      .catch((error) => sendResponse({ success: false, error: error.message }))
    return true
  }
  if (request.action === 'refreshCategories') {
    updateContextMenus()
      .then((categories) => sendResponse({ success: true, categories }))
      .catch((error) => sendResponse({ success: false, error: error.message }))
    return true
  }
  if (request.action === 'getCategories') {
    fetchSyncedCategories()
      .then((categories) => sendResponse({ success: true, categories }))
      .catch((error) => sendResponse({ success: false, categories: FALLBACK_CATEGORIES, error: error.message }))
    return true
  }
  return false
})

function notifyTabOrSystem(tabId, title, message, type) {
  if (tabId) {
    chrome.scripting.executeScript({
      target: { tabId },
      func: showInPageToast,
      args: [message, type]
    }).catch(() => {
      showNotification(title, message)
    })
  } else {
    showNotification(title, message)
  }
}

/**
 * 统一的收藏保存方法（供右键菜单和 popup 共用）
 */
async function saveWebsiteToApi({ url, title, iconUrl = '', favIconUrl = '', category = '', tabId = null }) {
  try {
    if (!url || !/^https?:\/\//i.test(url)) {
      const errMsg = '当前页面不支持收藏（仅支持 http/https 网页）'
      notifyTabOrSystem(tabId, '无法收藏', errMsg, 'error')
      return { success: false, error: errMsg }
    }

    const { userToken, currentUser, apiUrl: rawApiUrl, defaultCategory } = await chrome.storage.local.get([
      'userToken',
      'currentUser',
      'apiUrl',
      'defaultCategory'
    ])

    const apiUrl = normalizeApiUrl(rawApiUrl)

    if (!userToken || !currentUser) {
      const errMsg = '请先在扩展设置中登录账号'
      showNotification('请先登录', errMsg, () => {
        chrome.runtime.openOptionsPage()
      })
      return { success: false, error: errMsg }
    }

    if (!apiUrl) {
      const errMsg = '请先在扩展设置中配置 API 地址'
      showNotification('请先配置 API 地址', errMsg, () => {
        chrome.runtime.openOptionsPage()
      })
      return { success: false, error: errMsg }
    }

    const targetCategory = category || defaultCategory || '私密'
    const resolvedIconUrl = iconUrl || getIconUrl(url, '', favIconUrl)
    let fallbackName = url
    try {
      fallbackName = new URL(url).hostname
    } catch (e) {
      // keep raw url
    }

    const favorite = {
      name: (title && title.trim()) || fallbackName,
      url: url,
      desc: '',
      iconUrl: resolvedIconUrl,
      category: targetCategory
    }

    const response = await fetch(apiUrl + '/api/websites/add', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + userToken
      },
      body: JSON.stringify(favorite)
    })

    let result = {}
    try {
      result = await response.json()
    } catch (e) {
      // ignore non-JSON body
    }

    if (response.ok && result.success) {
      const msg = `"${favorite.name}" 已保存到「${favorite.category}」`
      notifyTabOrSystem(tabId, '收藏成功', msg, 'success')
      return { success: true, message: msg, category: favorite.category }
    }

    if (response.status === 401) {
      await chrome.storage.local.remove(['userToken'])
      const errMsg = '登录已失效，请在设置中重新登录'
      showNotification('登录已失效', '账号密码已修改或登录已过期，请重新登录', () => {
        chrome.runtime.openOptionsPage()
      })
      throw new Error(errMsg)
    }

    throw new Error(result.error || `收藏失败 (${response.status})`)
  } catch (error) {
    console.error('收藏失败:', error)
    notifyTabOrSystem(tabId, '收藏失败', '收藏失败: ' + error.message, 'error')
    return { success: false, error: error.message }
  }
}

// 快速收藏
async function quickSave(url, title, tab) {
  return saveWebsiteToApi({ url, title, favIconUrl: tab?.favIconUrl || '', tabId: tab?.id })
}

// 自定义图标收藏
async function customSave(url, title, customIconUrl, tab) {
  return saveWebsiteToApi({ url, title, iconUrl: customIconUrl, favIconUrl: tab?.favIconUrl || '', tabId: tab?.id })
}

// 保存到指定分类
async function saveToCategory(url, title, category, tab) {
  return saveWebsiteToApi({ url, title, favIconUrl: tab?.favIconUrl || '', category, tabId: tab?.id })
}

// 页面内提示函数（将被注入到页面执行）
function showInPageToast(message, type) {
  // 移除可能存在的旧提示
  const existing = document.getElementById('nav-helper-toast')
  if (existing) existing.remove()

  const toast = document.createElement('div')
  toast.id = 'nav-helper-toast'
  toast.style.cssText = `
    position: fixed;
    top: 20px;
    left: 50%;
    transform: translateX(-50%);
    background: ${type === 'success' ? 'rgba(16, 185, 129, 0.95)' : 'rgba(239, 68, 68, 0.95)'};
    color: white;
    padding: 12px 24px;
    border-radius: 8px;
    font-family: system-ui, -apple-system, sans-serif;
    font-size: 14px;
    font-weight: 500;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    z-index: 2147483647;
    transition: all 0.3s ease;
    opacity: 0;
    pointer-events: none;
    display: flex;
    align-items: center;
    gap: 8px;
    backdrop-filter: blur(4px);
  `

  const icon = type === 'success' ? '✓' : '✕'
  toast.innerHTML = `<span style="font-size: 16px">${icon}</span> <span>${message}</span>`

  document.body.appendChild(toast)

  // 动画显示
  requestAnimationFrame(() => {
    toast.style.top = '40px'
    toast.style.opacity = '1'
  })

  // 自动消失
  setTimeout(() => {
    toast.style.top = '20px'
    toast.style.opacity = '0'
    setTimeout(() => toast.remove(), 300)
  }, 3000)
}

// 显示通知
function showNotification(title, message, callback) {
  const options = {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/icon128.png'),
    title: title,
    message: message
  }

  if (callback) {
    options.requireInteraction = true
  }

  chrome.notifications.create(options, (notificationId) => {
    void chrome.runtime.lastError
    if (callback && notificationId) {
      const handler = (id) => {
        if (id === notificationId) {
          chrome.notifications.onClicked.removeListener(handler)
          callback()
        }
      }
      chrome.notifications.onClicked.addListener(handler)
    }
  })
}
