/**
 * 两级分类解析与多格式数据备份/恢复工具
 */

/**
 * 解析分类路径（支持 "一级分组/二级子分类" 与扁平分类）
 * @param {string} categoryName
 * @returns {{ full: string, group: string, sub: string|null, hasSub: boolean }}
 */
export function parseCategoryPath(categoryName) {
  const full = String(categoryName || '默认').trim() || '默认'
  const slashIdx = full.indexOf('/')
  if (slashIdx > 0 && slashIdx < full.length - 1) {
    const group = full.slice(0, slashIdx).trim()
    const sub = full.slice(slashIdx + 1).trim()
    if (group && sub) {
      return { full, group, sub, hasSub: true }
    }
  }
  return { full, group: full, sub: null, hasSub: false }
}

/**
 * 将已排序的分类列表聚合为两级分类树
 * @param {Array<{category: string, isPublic?: boolean, items: Array}>} sortedNavItems
 * @returns {Array<{ group: string, hasChildren: boolean, rootCategory: object|null, subCategories: Array, totalCount: number, isAllPrivate: boolean, categories: Array }>}
 */
export function buildCategoryTree(sortedNavItems = []) {
  const groupMap = new Map()

  for (const cat of sortedNavItems) {
    if (!cat || !cat.category) continue
    const parsed = parseCategoryPath(cat.category)
    if (!groupMap.has(parsed.group)) {
      groupMap.set(parsed.group, {
        group: parsed.group,
        hasChildren: false,
        rootCategory: null,
        subCategories: [],
        totalCount: 0,
        isAllPrivate: false,
        categories: []
      })
    }
    const node = groupMap.get(parsed.group)
    node.categories.push({
      category: cat.category,
      subLabel: parsed.sub || cat.category,
      hasSub: parsed.hasSub,
      isPublic: cat.isPublic !== false,
      items: Array.isArray(cat.items) ? cat.items : []
    })
  }

  const tree = []
  for (const node of groupMap.values()) {
    node.rootCategory = node.categories.find(c => !c.hasSub) || null
    node.subCategories = node.categories.filter(c => c.hasSub)
    node.totalCount = node.categories.reduce((sum, c) => sum + c.items.length, 0)
    node.isAllPrivate = node.group === '私密' || node.categories.every(c => c.isPublic === false)
    node.hasChildren = node.subCategories.length > 0
    tree.push(node)
  }
  return tree
}

/**
 * 检查 URL 是否为合法的 http/https 链接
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
 * 生成本站标准 JSON 备份载荷
 * @param {Array} navItems
 * @param {Array<string>|Set<string>} selectedCategories
 * @param {object|null} preferences
 */
export function buildBackupPayload(navItems = [], selectedCategories = null, preferences = null) {
  const selectedSet = selectedCategories
    ? (selectedCategories instanceof Set ? selectedCategories : new Set(selectedCategories))
    : null

  const categories = []
  const websites = []

  for (const cat of navItems) {
    if (!cat || !cat.category) continue
    if (selectedSet && selectedSet.size > 0 && !selectedSet.has(cat.category)) continue

    categories.push({
      name: cat.category,
      isPublic: cat.isPublic !== false
    })

    for (const item of cat.items || []) {
      if (!item || !item.url || !isSafeHttpUrl(item.url)) continue
      websites.push({
        name: item.name || item.url,
        url: item.url,
        category: cat.category,
        desc: item.desc || '',
        iconUrl: item.iconUrl || '',
        lanUrl: item.lanUrl && isSafeHttpUrl(item.lanUrl) ? item.lanUrl : '',
        darkIcon: !!item.darkIcon,
        isPublic: item.isPublic !== false
      })
    }
  }

  return {
    format: 'nav-website-backup',
    version: 2,
    exportedAt: new Date().toISOString(),
    categories,
    websites,
    preferences: preferences || null
  }
}

function normalizeWebsiteItem(raw, fallbackCategory = '默认') {
  const name = String(raw?.name || raw?.title || '').trim()
  const url = String(raw?.url || raw?.href || '').trim()
  if (!name || !isSafeHttpUrl(url)) return null

  const rawLan = String(raw?.lanUrl || raw?.lan_url || '').trim()
  const lanUrl = isSafeHttpUrl(rawLan) ? rawLan : ''
  const category = String(raw?.category || raw?.groupName || fallbackCategory || '默认').trim() || '默认'
  const desc = String(raw?.desc || raw?.description || '').trim()
  let iconUrl = ''
  if (typeof raw?.iconUrl === 'string') {
    iconUrl = raw.iconUrl.trim()
  } else if (typeof raw?.icon === 'string') {
    iconUrl = raw.icon.trim()
  } else if (raw?.icon && typeof raw.icon.src === 'string') {
    iconUrl = raw.icon.src.trim()
  }
  if (iconUrl && !iconUrl.startsWith('/') && !iconUrl.startsWith('text-icon:') && !isSafeHttpUrl(iconUrl)) {
    iconUrl = ''
  }

  return {
    name,
    url,
    category,
    desc,
    iconUrl,
    lanUrl,
    darkIcon: Boolean(raw?.darkIcon || raw?.dark_icon)
  }
}

/**
 * 解析导入的 JSON 备份文件（支持本站备份格式与 Sun-Panel 导出格式）
 * @param {string} rawJsonText
 * @returns {{ formatLabel: string, websites: Array, categories: Array<string>, preferences: object|null }}
 */
export function parseBackupImport(rawJsonText) {
  let data
  try {
    data = JSON.parse(rawJsonText)
  } catch {
    throw new Error('JSON 文件解析失败，请确认文件格式有效')
  }

  if (!data || typeof data !== 'object') {
    throw new Error('不支持的备份文件结构')
  }

  const websites = []
  let formatLabel = '通用 JSON 备份'
  let preferences = null

  // 1. 本站标准备份格式
  if (data.format === 'nav-website-backup' || Array.isArray(data.websites)) {
    formatLabel = 'Nav-Website 备份'
    for (const raw of data.websites || []) {
      const item = normalizeWebsiteItem(raw)
      if (item) websites.push(item)
    }
    if (data.preferences && typeof data.preferences === 'object') {
      preferences = data.preferences
    }
  } else if (Array.isArray(data.itemIconGroupList) || Array.isArray(data.groups)) {
    // 2. Sun-Panel 分组结构
    formatLabel = 'Sun-Panel 备份'
    const groups = data.itemIconGroupList || data.groups
    for (const group of groups) {
      const groupName = String(group?.title || group?.name || group?.groupName || 'Sun-Panel导入').trim()
      const children = group?.children || group?.icons || group?.items || group?.itemIconList || []
      for (const raw of children) {
        const item = normalizeWebsiteItem(raw, groupName)
        if (item) websites.push(item)
      }
    }
  } else if (Array.isArray(data.icons) || Array.isArray(data.items) || Array.isArray(data.itemIconList)) {
    // 3. Sun-Panel 扁平图标列表
    formatLabel = 'Sun-Panel 备份'
    const list = data.icons || data.items || data.itemIconList
    for (const raw of list) {
      const item = normalizeWebsiteItem(raw, 'Sun-Panel导入')
      if (item) websites.push(item)
    }
  } else if (Array.isArray(data)) {
    // 4. 纯数组格式
    for (const raw of data) {
      const item = normalizeWebsiteItem(raw)
      if (item) websites.push(item)
    }
  } else {
    throw new Error('未识别到可导入的书签数据')
  }

  const categories = [...new Set(websites.map(w => w.category))]
  return {
    formatLabel,
    websites,
    categories,
    preferences
  }
}

