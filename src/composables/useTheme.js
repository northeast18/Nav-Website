import { ref, watch, onMounted } from 'vue'
import { isSafeHttpUrl } from '../utils/categories'
import { THEME_PRESET_MAP, hexToRgbSpace, hexToRgba } from '../utils/themePresets'

// 预设主题色 (Updated to space-separated RGB for Tailwind opacity support)
const PRESET_COLORS = {
  tech: {
    name: '科技蓝',
    from: '59 130 246',
    to: '14 165 233',
    bg: {
      dark: { from: '2 6 23', to: '15 23 42' },
      light: { from: '239 246 255', to: '203 213 225' }
    }
  },
  minimal: {
    name: '极简白',
    from: '148 163 184',
    to: '226 232 240',
    bg: {
      dark: { from: '2 6 23', to: '15 23 42' },
      light: { from: '241 245 249', to: '226 232 240' }
    }
  },
  purple: {
    name: '梦幻紫',
    from: '147 51 234',
    to: '236 72 153',
    bg: {
      dark: { from: '88 28 135', to: '15 23 42' },
      light: { from: '245 243 255', to: '233 213 255' }
    }
  },
  emerald: {
    name: '清新绿',
    from: '16 185 129',
    to: '52 211 153',
    bg: {
      dark: { from: '6 78 59', to: '15 23 42' },
      light: { from: '232 253 245', to: '219 252 240' }
    }
  },
  orange: {
    name: '活力橙',
    from: '249 115 22',
    to: '251 146 60',
    bg: {
      dark: { from: '67 20 7', to: '15 23 42' },
      light: { from: '254 245 235', to: '252 240 230' }
    }
  },
  rose: {
    name: '樱花粉',
    from: '244 63 94',
    to: '251 113 133',
    bg: {
      dark: { from: '76 5 25', to: '15 23 42' },
      light: { from: '255 241 242', to: '255 228 230' }
    }
  },
  teal: {
    name: '海洋青',
    from: '13 148 136',
    to: '45 212 191',
    bg: {
      dark: { from: '17 94 89', to: '15 23 42' },
      light: { from: '240 253 250', to: '204 251 241' }
    }
  },
  sunset: {
    name: '落日红',
    from: '239 68 68',
    to: '249 115 22',
    bg: {
      dark: { from: '127 29 29', to: '15 23 42' },
      light: { from: '254 242 242', to: '254 243 199' }
    }
  },
  dark: {
    name: '暗夜',
    from: '71 85 105',
    to: '30 41 59',
    bg: {
      dark: { from: '2 6 23', to: '0 0 0' },
      light: { from: '241 245 249', to: '203 213 225' }
    }
  }
}

const DEFAULT_SETTINGS = {
  mode: 'dark',
  themePreset: '',
  primaryColor: 'minimal',
  backgroundType: 'default',
  bgImage: '',
  saturation: 100,
  glassEffect: 30,
  blur: 10,
  bgBrightness: 100,
  layout: 'top',
  cardDensity: 'normal',
  siteTitle: '我的私人导航',
  frequentLimit: 16,
  customEngines: []
}

const settings = ref({ ...DEFAULT_SETTINGS })

const rgbToHsl = (r, g, b) => {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  let h, s, l = (max + min) / 2

  if (max === min) {
    h = s = 0
  } else {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break
      case g: h = (b - r) / d + 2; break
      case b: h = (r - g) / d + 4; break
    }
    h /= 6
  }

  return { h: h * 360, s: s * 100, l: l * 100 }
}

const hslToRgb = (h, s, l) => {
  h /= 360; s /= 100; l /= 100
  let r, g, b

  if (s === 0) {
    r = g = b = l
  } else {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1
      if (t > 1) t -= 1
      if (t < 1/6) return p + (q - p) * 6 * t
      if (t < 1/2) return q
      if (t < 2/3) return p + (q - p) * (2/3 - t) * 6
      return p
    }

    const q = l < 0.5 ? l * (1 + s) : l + s - l * s
    const p = 2 * l - q
    r = hue2rgb(p, q, h + 1/3)
    g = hue2rgb(p, q, h)
    b = hue2rgb(p, q, h - 1/3)
  }

  return `${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)}`
}

const getDynamicBg = (primaryRgb, isDark, brightnessFactor) => {
  const [r, g, b] = primaryRgb.split(' ').map(Number)
  const { h, s } = rgbToHsl(r, g, b)
  
  let bgFromRgb, bgToRgb
  
  if (isDark) {
    const targetSat = Math.min(s, 15)
    bgFromRgb = hslToRgb(h, targetSat, 4 * brightnessFactor)
    bgToRgb = hslToRgb(h, targetSat * 0.7, 8 * brightnessFactor)
  } else {
    const targetSat = Math.min(s, 6)
    bgFromRgb = hslToRgb(h, targetSat, Math.min(100, 98 * brightnessFactor))
    bgToRgb = hslToRgb(h, targetSat * 1.5, Math.min(100, 94 * brightnessFactor))
  }
  
  return { from: bgFromRgb, to: bgToRgb }
}

const adjustBrightness = (rgbColor, factor, isDark) => {
  const [r, g, b] = rgbColor.split(' ').map(Number)
  let adjustedFactor = factor

  if (isDark) {
    adjustedFactor = Math.min(1.5, factor)
  } else {
    adjustedFactor = Math.max(0.7, factor)
  }

  const newR = Math.min(255, Math.round(r * adjustedFactor))
  const newG = Math.min(255, Math.round(g * adjustedFactor))
  const newB = Math.min(255, Math.round(b * adjustedFactor))

  return `${newR} ${newG} ${newB}`
}

// 应用主题到 DOM
const applyTheme = () => {
  const root = document.documentElement
  const s = settings.value

  // 1. 设置模式 (Dark/Light)
  const isDark = s.mode === 'auto'
    ? (window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)').matches : true)
    : s.mode === 'dark'

  root.classList.toggle('dark', isDark)
  root.classList.toggle('light', !isDark)

  const blurPx = Math.floor((s.glassEffect / 100) * 20) // 0px to 20px
  const bgOpacity = 0.3 + (s.glassEffect / 100) * 0.6   // 0.3 to 0.9

  const activePreset = s.themePreset ? THEME_PRESET_MAP[s.themePreset] : null

  const applyNavSurfaceVars = ({ isFlat = false, cardHex = '', accentHex = '' } = {}) => {
    if (isFlat) {
      root.style.setProperty('--nav-blur', '0px')
      root.style.setProperty('--nav-surface', hexToRgba(cardHex, 0.92))
      root.style.setProperty('--nav-surface-strong', hexToRgba(cardHex, 0.98))
      root.style.setProperty('--nav-border', isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.1)')
      root.style.setProperty('--nav-shadow', isDark ? '0 8px 24px rgba(0, 0, 0, 0.28)' : '0 6px 20px rgba(15, 23, 42, 0.08)')
      root.style.setProperty('--nav-item-bg', hexToRgba(cardHex, isDark ? 0.55 : 0.72))
      root.style.setProperty('--nav-item-hover-bg', hexToRgba(accentHex, isDark ? 0.16 : 0.1))
      root.style.setProperty('--nav-item-active-bg', hexToRgba(accentHex, isDark ? 0.24 : 0.14))
      root.style.setProperty('--nav-item-border', isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.1)')
      root.style.setProperty('--nav-item-active-border', hexToRgba(accentHex, isDark ? 0.45 : 0.3))
      root.style.setProperty('--nav-text', 'var(--text-primary)')
      root.style.setProperty('--nav-muted', 'var(--text-secondary)')
      root.style.setProperty('--nav-active-text', isDark ? '#ffffff' : accentHex)
      return
    }

    root.style.setProperty('--nav-blur', '16px')
    if (isDark) {
      root.style.setProperty('--nav-surface', 'rgba(15, 23, 42, 0.68)')
      root.style.setProperty('--nav-surface-strong', 'rgba(15, 23, 42, 0.95)')
      root.style.setProperty('--nav-border', 'rgba(148, 163, 184, 0.2)')
      root.style.setProperty('--nav-shadow', '0 8px 24px rgba(0, 0, 0, 0.28)')
      root.style.setProperty('--nav-item-bg', 'rgba(30, 41, 59, 0.52)')
      root.style.setProperty('--nav-item-hover-bg', 'rgba(51, 65, 85, 0.68)')
      root.style.setProperty('--nav-item-active-bg', 'rgba(var(--primary-from) / 0.22)')
      root.style.setProperty('--nav-item-border', 'rgba(148, 163, 184, 0.22)')
      root.style.setProperty('--nav-item-active-border', 'rgba(var(--primary-from) / 0.48)')
      root.style.setProperty('--nav-text', 'var(--text-primary)')
      root.style.setProperty('--nav-muted', 'var(--text-secondary)')
      root.style.setProperty('--nav-active-text', '#ffffff')
    } else {
      root.style.setProperty('--nav-surface', 'rgba(255, 255, 255, 0.62)')
      root.style.setProperty('--nav-surface-strong', 'rgba(255, 255, 255, 0.94)')
      root.style.setProperty('--nav-border', 'rgba(255, 255, 255, 0.58)')
      root.style.setProperty('--nav-shadow', '0 6px 20px rgba(15, 23, 42, 0.08)')
      root.style.setProperty('--nav-item-bg', 'rgba(255, 255, 255, 0.58)')
      root.style.setProperty('--nav-item-hover-bg', 'rgba(255, 255, 255, 0.84)')
      root.style.setProperty('--nav-item-active-bg', 'rgba(255, 255, 255, 0.88)')
      root.style.setProperty('--nav-item-border', 'rgba(148, 163, 184, 0.28)')
      root.style.setProperty('--nav-item-active-border', 'rgba(var(--primary-from) / 0.35)')
      root.style.setProperty('--nav-text', 'var(--text-primary)')
      root.style.setProperty('--nav-muted', 'var(--text-secondary)')
      root.style.setProperty('--nav-active-text', 'rgb(var(--primary-from))')
    }
  }

  if (activePreset) {
    // 2A. 22 套精选主题（多层径向光晕毛玻璃 / 纸感莫兰迪）
    const bgConfig = isDark ? activePreset.dark : activePreset.light
    root.style.setProperty('--page-background', bgConfig.value)

    const accentHex = isDark ? activePreset.darkAccentColor : activePreset.accentColor
    const accentRgb = hexToRgbSpace(accentHex)
    root.style.setProperty('--primary-from', accentRgb)
    root.style.setProperty('--primary-to', accentRgb)

    const cardHex = isDark ? activePreset.darkCardBackgroundColor : activePreset.cardBackgroundColor
    const cardOpacity = activePreset.surface === 'flat'
      ? activePreset.cardBackgroundOpacity
      : (0.22 + (s.glassEffect / 100) * 0.55)
    root.style.setProperty('--card-bg', hexToRgba(cardHex, cardOpacity))
    root.style.setProperty('--card-blur', activePreset.surface === 'flat' ? '0px' : `${blurPx}px`)
    root.style.setProperty('--card-border', isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)')
    root.style.setProperty('--text-primary', isDark ? activePreset.darkCardTitleColor : activePreset.lightCardTitleColor)
    root.style.setProperty('--text-secondary', isDark ? activePreset.darkCardDescriptionColor : activePreset.lightCardDescriptionColor)
    root.style.setProperty('--page-overlay', bgConfig.mask > 0 ? hexToRgba(bgConfig.maskColor, bgConfig.mask) : 'transparent')

    applyNavSurfaceVars({
      isFlat: activePreset.surface === 'flat',
      cardHex,
      accentHex
    })
  } else {
    // 2B. 经典单色 / 自定义主题色
    let fromColor, toColor
    let bgFrom, bgTo

    if (PRESET_COLORS[s.primaryColor]) {
      const preset = PRESET_COLORS[s.primaryColor]
      fromColor = preset.from
      toColor = preset.to

      const bg = isDark ? preset.bg.dark : preset.bg.light
      const brightnessFactor = s.bgBrightness / 100

      bgFrom = adjustBrightness(bg.from, brightnessFactor, isDark)
      bgTo = adjustBrightness(bg.to, brightnessFactor, isDark)
    } else if (typeof s.primaryColor === 'string' && s.primaryColor.startsWith('#')) {
      fromColor = hexToRgbSpace(s.primaryColor)
      toColor = fromColor

      const brightnessFactor = s.bgBrightness / 100
      const { from: dynamicBgFrom, to: dynamicBgTo } = getDynamicBg(fromColor, isDark, brightnessFactor)
      bgFrom = dynamicBgFrom
      bgTo = dynamicBgTo
    } else {
      const preset = PRESET_COLORS.tech
      fromColor = preset.from
      toColor = preset.to
      const bg = isDark ? preset.bg.dark : preset.bg.light
      const brightnessFactor = s.bgBrightness / 100

      bgFrom = adjustBrightness(bg.from, brightnessFactor, isDark)
      bgTo = adjustBrightness(bg.to, brightnessFactor, isDark)
    }

    root.style.setProperty('--primary-from', fromColor)
    root.style.setProperty('--primary-to', toColor)
    root.style.setProperty('--page-bg-from', bgFrom)
    root.style.setProperty('--page-bg-to', bgTo)
    root.style.setProperty('--page-background', `linear-gradient(to bottom right, rgb(${bgFrom}), rgb(${bgTo}))`)
    root.style.setProperty(
      '--card-bg',
      isDark
        ? hexToRgba('#0f172a', 0.45 + (s.glassEffect / 100) * 0.35)
        : hexToRgba('#ffffff', 0.45 + (s.glassEffect / 100) * 0.45)
    )
    root.style.setProperty('--card-blur', `${blurPx}px`)
    root.style.setProperty('--card-border', isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.06)')
    root.style.setProperty('--text-primary', isDark ? '#f8fafc' : '#1e293b')
    root.style.setProperty('--text-secondary', isDark ? '#94a3b8' : '#64748b')
    root.style.setProperty('--page-overlay', isDark ? 'rgba(0, 0, 0, 0.1)' : 'rgba(0, 0, 0, 0.03)')

    applyNavSurfaceVars({ isFlat: false })
  }

  // 3. 设置背景图片
  if (s.backgroundType === 'custom' && s.bgImage) {
    root.style.setProperty('--bg-image', `url('${s.bgImage}')`)
    root.style.setProperty('--bg-opacity', '1')
  } else if (s.backgroundType === 'default') {
    root.style.setProperty('--bg-image', `url('/bg.jpg')`)
    root.style.setProperty('--bg-opacity', '0.4')
  } else {
    root.style.setProperty('--bg-image', 'none')
    root.style.setProperty('--bg-opacity', '0')
  }

  root.style.setProperty('--bg-saturation', `${s.saturation}%`)
  root.style.setProperty('--bg-brightness', `${s.bgBrightness}%`)

  // 4. 设置玻璃效果
  root.style.setProperty('--glass-blur', `${blurPx}px`)
  root.style.setProperty('--glass-bg-opacity', bgOpacity)

  // 5. 同步站点标题
  if (typeof document !== 'undefined') {
    document.title = (s.siteTitle && s.siteTitle.trim()) ? s.siteTitle.trim() : '我的私人导航'
  }
}

// 处理背景上传
const handleBackgroundUpload = (file) => {
  const reader = new FileReader()
  reader.onload = (e) => {
    settings.value.bgImage = e.target.result
    settings.value.backgroundType = 'custom'
  }
  reader.readAsDataURL(file)
}

const resetBackground = () => {
  settings.value.backgroundType = 'none'
  settings.value.bgImage = ''
}

const setDefaultBackground = () => {
  settings.value.backgroundType = 'default'
  settings.value.bgImage = ''
}

const selectThemePreset = (presetId) => {
  settings.value.themePreset = presetId
  if (settings.value.backgroundType !== 'custom') {
    settings.value.backgroundType = 'preset'
  }
}

const clearThemePreset = () => {
  settings.value.themePreset = ''
  if (settings.value.backgroundType === 'preset') {
    settings.value.backgroundType = 'default'
  }
}

const resetDefaultSettings = () => {
  settings.value = {
    ...DEFAULT_SETTINGS,
    customEngines: []
  }
}

const exportPreferences = () => {
  const s = settings.value
  return {
    mode: s.mode,
    themePreset: s.themePreset || '',
    primaryColor: s.primaryColor,
    backgroundType: s.backgroundType === 'custom' ? 'default' : s.backgroundType,
    saturation: s.saturation,
    glassEffect: s.glassEffect,
    bgBrightness: s.bgBrightness,
    layout: s.layout,
    cardDensity: s.cardDensity,
    siteTitle: s.siteTitle,
    frequentLimit: s.frequentLimit,
    customEngines: Array.isArray(s.customEngines) ? s.customEngines.map(e => ({ ...e })) : []
  }
}

const applyPreferences = (prefs) => {
  if (!prefs || typeof prefs !== 'object') return
  const next = { ...settings.value }
  if (['auto', 'dark', 'light'].includes(prefs.mode)) next.mode = prefs.mode
  if (typeof prefs.themePreset === 'string' && (prefs.themePreset === '' || THEME_PRESET_MAP[prefs.themePreset])) {
    next.themePreset = prefs.themePreset
    if (prefs.themePreset && next.backgroundType !== 'custom') {
      next.backgroundType = 'preset'
    }
  }
  if (typeof prefs.primaryColor === 'string' && prefs.primaryColor.trim()) next.primaryColor = prefs.primaryColor.trim()
  if (['default', 'none', 'preset'].includes(prefs.backgroundType)) next.backgroundType = prefs.backgroundType
  if (typeof prefs.saturation === 'number') next.saturation = Math.min(200, Math.max(0, prefs.saturation))
  if (typeof prefs.glassEffect === 'number') next.glassEffect = Math.min(100, Math.max(0, prefs.glassEffect))
  if (typeof prefs.bgBrightness === 'number') next.bgBrightness = Math.min(130, Math.max(70, prefs.bgBrightness))
  if (['top', 'sidebar'].includes(prefs.layout)) next.layout = prefs.layout
  if (['compact', 'normal', 'comfortable'].includes(prefs.cardDensity)) next.cardDensity = prefs.cardDensity
  if (typeof prefs.siteTitle === 'string' && prefs.siteTitle.trim()) next.siteTitle = prefs.siteTitle.trim().slice(0, 40)
  if ([8, 12, 16, 24, 32].includes(Number(prefs.frequentLimit))) next.frequentLimit = Number(prefs.frequentLimit)
  if (Array.isArray(prefs.customEngines)) {
    next.customEngines = prefs.customEngines
      .filter(e => e && typeof e.name === 'string' && e.name.trim() && isSafeHttpUrl(e.url))
      .map(e => ({
        name: e.name.trim().slice(0, 20),
        url: e.url.trim(),
        icon: typeof e.icon === 'string' && isSafeHttpUrl(e.icon) ? e.icon.trim() : ''
      }))
  }
  settings.value = next
}

export function useTheme() {
  onMounted(() => {
    // 从 localStorage 加载设置
    const saved = localStorage.getItem('themeSettings')
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        settings.value = {
          ...DEFAULT_SETTINGS,
          ...parsed,
          customEngines: Array.isArray(parsed.customEngines) ? parsed.customEngines : []
        }
      } catch (e) {
        console.error('Failed to parse theme settings', e)
      }
    }
    applyTheme()
  })

  // 监听设置变化并保存
  watch(settings, (newSettings) => {
    localStorage.setItem('themeSettings', JSON.stringify(newSettings))
    applyTheme()
  }, { deep: true })

  // 监听系统主题变化
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (settings.value.mode === 'auto') {
        applyTheme()
      }
    })
  }

  return {
    settings,
    PRESET_COLORS,
    handleBackgroundUpload,
    resetBackground,
    setDefaultBackground,
    selectThemePreset,
    clearThemePreset,
    resetDefaultSettings,
    exportPreferences,
    applyPreferences
  }
}
