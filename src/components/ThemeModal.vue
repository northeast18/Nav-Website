<template>
  <div v-if="show" class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto" @click.self="cancelAndRestore">
    <div class="fixed inset-0 bg-black/70 backdrop-blur-md pointer-events-none"></div>

    <div class="relative bg-gradient-to-br from-gray-800/95 to-gray-900/95 border border-white/10 rounded-2xl sm:rounded-3xl shadow-2xl p-4 sm:p-6 w-full max-w-lg my-auto max-h-[90dvh] sm:max-h-[85dvh] flex flex-col overflow-hidden">
      <!-- 光效背景 -->
      <div class="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-primary-to/10 rounded-2xl sm:rounded-3xl pointer-events-none"></div>

      <div class="relative z-10 flex flex-col min-h-0 flex-1">
        <!-- 标题 -->
        <div class="flex justify-between items-center mb-4 flex-shrink-0">
          <div>
            <h3 class="text-xl font-bold text-white flex items-center gap-2">
              <svg class="w-6 h-6 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
              </svg>
              外观与布局设置中心
            </h3>
            <p class="text-xs text-gray-400 mt-0.5">调节参数即时预览效果，点击“保存设置”正式生效</p>
          </div>
          <button @click="cancelAndRestore" class="text-gray-400 hover:text-white transition-colors p-2 hover:bg-white/5 rounded-xl">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- Tab 导航 -->
        <div class="flex bg-gray-900/60 p-1 rounded-xl border border-white/5 mb-4 flex-shrink-0">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            @click="activeTab = tab.id"
            class="flex-1 py-1.5 px-2 text-xs sm:text-sm font-medium rounded-lg transition-all"
            :class="activeTab === tab.id ? 'bg-primary text-white shadow-md' : 'text-gray-400 hover:text-white'"
          >
            {{ tab.label }}
          </button>
        </div>

        <!-- 内容滚动区 -->
        <div class="overflow-y-auto flex-1 min-h-0 pr-1 -mr-1 custom-scrollbar space-y-5">
          <!-- Tab 1: 外观主题 -->
          <template v-if="activeTab === 'appearance'">
            <!-- 1. 模式选择 -->
            <div>
              <h4 class="text-sm font-semibold text-gray-300 mb-2.5">主题模式</h4>
              <div class="grid grid-cols-3 gap-2">
                <button
                  v-for="mode in modes"
                  :key="mode.value"
                  type="button"
                  @click="settings.mode = mode.value"
                  class="px-3 py-2 rounded-lg text-sm font-medium transition-all duration-300 border"
                  :class="settings.mode === mode.value
                    ? 'bg-primary/80 border-primary/50 text-white shadow-lg shadow-primary/30'
                    : 'bg-gray-700/40 border-white/5 text-gray-400 hover:bg-gray-700/60 hover:text-gray-300'"
                >
                  {{ mode.label }}
                </button>
              </div>
            </div>

            <!-- 2. 精选内置主题（22 套：13 光晕毛玻璃 + 9 纸感莫兰迪） -->
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <h4 class="text-sm font-semibold text-gray-300">精选内置主题 (22 套)</h4>
                <div class="flex bg-gray-900/60 p-0.5 rounded-lg border border-white/5 text-[11px]">
                  <button
                    type="button"
                    @click="presetCategory = 'glass'"
                    class="px-2 py-1 rounded-md transition-colors"
                    :class="presetCategory === 'glass' ? 'bg-primary text-white' : 'text-gray-400 hover:text-white'"
                  >
                    光晕毛玻璃 (13)
                  </button>
                  <button
                    type="button"
                    @click="presetCategory === 'flat'"
                    class="px-2 py-1 rounded-md transition-colors"
                    :class="presetCategory === 'flat' ? 'bg-primary text-white' : 'text-gray-400 hover:text-white'"
                  >
                    纸感莫兰迪 (9)
                  </button>
                </div>
              </div>

              <div class="grid grid-cols-3 gap-2">
                <button
                  v-for="preset in displayedPresets"
                  :key="preset.id"
                  type="button"
                  @click="selectThemePreset(preset.id)"
                  :title="preset.description"
                  class="group relative rounded-xl p-1.5 border text-left transition-all overflow-hidden"
                  :class="settings.themePreset === preset.id
                    ? 'border-primary ring-2 ring-primary/50 scale-[1.02] shadow-lg'
                    : 'border-white/10 hover:border-white/30'"
                >
                  <div
                    class="w-full h-11 rounded-lg p-1.5 flex items-end justify-between border border-white/10"
                    :style="{ background: isPreviewDark ? preset.dark.value : preset.light.value }"
                  >
                    <div
                      class="w-7 h-5 rounded border border-white/15"
                      :style="{
                        backgroundColor: hexToRgba(
                          isPreviewDark ? preset.darkCardBackgroundColor : preset.cardBackgroundColor,
                          preset.surface === 'flat' ? 0.92 : 0.45
                        )
                      }"
                    ></div>
                    <span
                      class="w-3 h-3 rounded-full border border-white/40 shadow"
                      :style="{ backgroundColor: isPreviewDark ? preset.darkAccentColor : preset.accentColor }"
                    ></span>
                  </div>
                  <div class="mt-1 px-0.5 flex items-center justify-between gap-1">
                    <span class="text-[11px] font-medium text-gray-200 truncate">{{ preset.label }}</span>
                    <span v-if="settings.themePreset === preset.id" class="text-[10px] text-primary font-bold">✓</span>
                  </div>
                </button>
              </div>
            </div>

            <!-- 3. 经典单色与自定义强调色 -->
            <div>
              <div class="flex items-center justify-between mb-2.5">
                <h4 class="text-sm font-semibold text-gray-300">经典单色 / 自定义色</h4>
                <span v-if="settings.themePreset" class="text-[11px] text-gray-400">点击下方将切换回经典单色</span>
              </div>
              <div class="flex flex-wrap gap-2 mb-3">
                <button
                  v-for="(color, key) in PRESET_COLORS"
                  :key="key"
                  type="button"
                  @click="pickClassicColor(key)"
                  class="w-8 h-8 rounded-full border-2 transition-all duration-300 hover:scale-110"
                  :class="!settings.themePreset && settings.primaryColor === key ? 'border-white scale-110 shadow-lg' : 'border-white/20'"
                  :style="{ background: `linear-gradient(135deg, rgb(${color.from}), rgb(${color.to}))` }"
                  :title="color.name"
                ></button>
              </div>
              <div class="flex items-center gap-3 p-3 bg-gray-700/30 rounded-lg border border-white/5">
                <input
                  v-model="customColor"
                  type="color"
                  class="w-10 h-10 rounded cursor-pointer border-0 bg-transparent"
                  @input="pickCustomHexColor"
                >
                <span class="text-sm text-gray-400">自定义颜色 ({{ customColor }})</span>
              </div>
            </div>

            <!-- 4. 背景设置 -->
            <div>
              <h4 class="text-sm font-semibold text-gray-300 mb-2.5">背景图片</h4>
              <div class="space-y-3">
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    v-if="settings.themePreset"
                    type="button"
                    @click="settings.backgroundType = 'preset'"
                    class="px-2.5 py-2 rounded-lg text-xs font-medium transition-all border"
                    :class="settings.backgroundType === 'preset'
                      ? 'bg-primary/80 border-primary/50 text-white'
                      : 'bg-gray-700/40 border-white/5 text-gray-400'"
                  >
                    跟随主题
                  </button>
                  <button
                    type="button"
                    @click="setDefaultBackground"
                    class="px-2.5 py-2 rounded-lg text-xs font-medium transition-all border"
                    :class="settings.backgroundType === 'default'
                      ? 'bg-primary/80 border-primary/50 text-white'
                      : 'bg-gray-700/40 border-white/5 text-gray-400'"
                  >
                    默认壁纸
                  </button>
                  <button
                    type="button"
                    @click="resetBackground"
                    class="px-2.5 py-2 rounded-lg text-xs font-medium transition-all border"
                    :class="settings.backgroundType === 'none'
                      ? 'bg-primary/80 border-primary/50 text-white'
                      : 'bg-gray-700/40 border-white/5 text-gray-400'"
                  >
                    纯色极简
                  </button>
                  <label
                    class="px-2.5 py-2 rounded-lg text-xs font-medium transition-all border text-center cursor-pointer"
                    :class="settings.backgroundType === 'custom'
                      ? 'bg-primary/80 border-primary/50 text-white'
                      : 'bg-gray-700/40 border-white/5 text-gray-400'"
                  >
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      class="hidden"
                      @change="handleFileChange"
                    >
                    自定义上传
                  </label>
                </div>
                <div class="p-3 bg-gray-700/30 rounded-lg border border-white/5">
                  <div class="flex justify-between text-xs text-gray-400 mb-2">
                    <span>背景饱和度</span>
                    <span>{{ settings.saturation }}%</span>
                  </div>
                  <input
                    v-model.number="settings.saturation"
                    type="range"
                    min="0"
                    max="200"
                    class="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-primary"
                  >
                </div>
              </div>
            </div>

            <!-- 4. 玻璃效果与亮度 -->
            <div>
              <h4 class="text-sm font-semibold text-gray-300 mb-2.5">玻璃效果与亮度</h4>
              <div class="grid grid-cols-4 gap-2 mb-3">
                <button
                  v-for="level in glassLevels"
                  :key="level.value"
                  type="button"
                  @click="settings.glassEffect = level.value"
                  class="px-3 py-2 rounded-lg text-xs font-medium transition-all border"
                  :class="Math.abs(settings.glassEffect - level.value) < 10
                    ? 'bg-primary/80 border-primary/50 text-white'
                    : 'bg-gray-700/40 border-white/5 text-gray-400'"
                >
                  {{ level.label }}
                </button>
              </div>
              <div class="space-y-3">
                <div class="p-3 bg-gray-700/30 rounded-lg border border-white/5">
                  <div class="flex justify-between text-xs text-gray-400 mb-2">
                    <span>毛玻璃强度</span>
                    <span>{{ settings.glassEffect }}%</span>
                  </div>
                  <input
                    v-model.number="settings.glassEffect"
                    type="range"
                    min="0"
                    max="100"
                    class="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-primary"
                  >
                </div>
                <div class="p-3 bg-gray-700/30 rounded-lg border border-white/5">
                  <div class="flex justify-between text-xs text-gray-400 mb-2">
                    <span>背景亮度</span>
                    <span>{{ settings.bgBrightness }}%</span>
                  </div>
                  <input
                    v-model.number="settings.bgBrightness"
                    type="range"
                    min="70"
                    max="130"
                    step="1"
                    class="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-primary"
                  >
                </div>
              </div>
            </div>
          </template>

          <!-- Tab 2: 布局与站点 -->
          <template v-else-if="activeTab === 'layout'">
            <!-- 导航布局模式 -->
            <div>
              <h4 class="text-sm font-semibold text-gray-300 mb-2.5">导航布局模式</h4>
              <div class="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  @click="settings.layout = 'top'"
                  class="p-3 rounded-xl border text-left transition-all"
                  :class="settings.layout === 'top'
                    ? 'bg-primary/20 border-primary text-white shadow-lg shadow-primary/20'
                    : 'bg-gray-700/30 border-white/5 text-gray-400 hover:bg-gray-700/50'"
                >
                  <div class="w-full h-12 rounded-lg bg-gray-900/60 border border-white/10 p-1.5 mb-2 flex flex-col gap-1.5">
                    <div class="h-2 w-full rounded bg-primary/60"></div>
                    <div class="flex-1 grid grid-cols-4 gap-1">
                      <div class="rounded bg-white/10"></div>
                      <div class="rounded bg-white/10"></div>
                      <div class="rounded bg-white/10"></div>
                      <div class="rounded bg-white/10"></div>
                    </div>
                  </div>
                  <div class="text-sm font-medium">顶部导航</div>
                  <div class="text-[11px] text-gray-400">居中胶囊分类，适合大屏简洁起始页</div>
                </button>

                <button
                  type="button"
                  @click="settings.layout = 'sidebar'"
                  class="p-3 rounded-xl border text-left transition-all"
                  :class="settings.layout === 'sidebar'
                    ? 'bg-primary/20 border-primary text-white shadow-lg shadow-primary/20'
                    : 'bg-gray-700/30 border-white/5 text-gray-400 hover:bg-gray-700/50'"
                >
                  <div class="w-full h-12 rounded-lg bg-gray-900/60 border border-white/10 p-1.5 mb-2 flex gap-1.5">
                    <div class="w-5 h-full rounded bg-primary/60"></div>
                    <div class="flex-1 grid grid-cols-3 gap-1">
                      <div class="rounded bg-white/10"></div>
                      <div class="rounded bg-white/10"></div>
                      <div class="rounded bg-white/10"></div>
                    </div>
                  </div>
                  <div class="text-sm font-medium">左侧边栏</div>
                  <div class="text-[11px] text-gray-400">支持折叠两级分类树，书签多时更高效</div>
                </button>
              </div>
            </div>

            <!-- 卡片密度 -->
            <div>
              <h4 class="text-sm font-semibold text-gray-300 mb-2.5">卡片布局密度</h4>
              <div class="grid grid-cols-3 gap-2">
                <button
                  v-for="item in densityOptions"
                  :key="item.value"
                  type="button"
                  @click="settings.cardDensity = item.value"
                  class="px-3 py-2.5 rounded-xl border text-center transition-all"
                  :class="settings.cardDensity === item.value
                    ? 'bg-primary/80 border-primary/50 text-white shadow-lg shadow-primary/20'
                    : 'bg-gray-700/40 border-white/5 text-gray-400 hover:text-gray-200'"
                >
                  <div class="text-sm font-medium">{{ item.label }}</div>
                  <div class="text-[10px] opacity-80">{{ item.desc }}</div>
                </button>
              </div>
            </div>

            <!-- 站点标题 -->
            <div>
              <h4 class="text-sm font-semibold text-gray-300 mb-2">自定义站点标题</h4>
              <input
                v-model="settings.siteTitle"
                type="text"
                maxlength="40"
                placeholder="例如：我的私人导航"
                class="w-full px-3.5 py-2.5 rounded-xl bg-gray-900/60 border border-white/10 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50"
              >
            </div>

            <!-- 常用书签展示数量 -->
            <div>
              <h4 class="text-sm font-semibold text-gray-300 mb-2.5">“常用”模块最大展示数量</h4>
              <div class="grid grid-cols-5 gap-2">
                <button
                  v-for="cnt in [8, 12, 16, 24, 32]"
                  :key="cnt"
                  type="button"
                  @click="settings.frequentLimit = cnt"
                  class="py-2 rounded-lg text-xs font-medium border transition-all"
                  :class="settings.frequentLimit === cnt
                    ? 'bg-primary/80 border-primary/50 text-white'
                    : 'bg-gray-700/40 border-white/5 text-gray-400 hover:text-white'"
                >
                  {{ cnt }} 个
                </button>
              </div>
            </div>
          </template>

          <!-- Tab 3: 搜索引擎 -->
          <template v-else-if="activeTab === 'engines'">
            <div>
              <h4 class="text-sm font-semibold text-gray-300 mb-2">添加自定义搜索引擎</h4>
              <div class="p-3 bg-gray-900/50 rounded-xl border border-white/10 space-y-2.5">
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    v-model="newEngine.name"
                    type="text"
                    maxlength="20"
                    placeholder="名称 (如 Perplexity)"
                    class="px-3 py-2 rounded-lg bg-gray-800/80 border border-white/10 text-xs text-white placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                  <input
                    v-model="newEngine.url"
                    type="url"
                    placeholder="搜索 URL，如 https://www.perplexity.ai/search?q="
                    class="sm:col-span-2 px-3 py-2 rounded-lg bg-gray-800/80 border border-white/10 text-xs text-white placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                </div>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[11px] text-gray-400">支持在 URL 中写 <code class="text-primary">{query}</code> 占位符或直接以查询参数结尾</span>
                  <button
                    type="button"
                    @click="addCustomEngine"
                    class="px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-white text-xs font-medium whitespace-nowrap transition-colors"
                  >
                    + 添加引擎
                  </button>
                </div>
                <p v-if="engineError" class="text-xs text-red-400">{{ engineError }}</p>
              </div>
            </div>

            <!-- 自定义列表 -->
            <div>
              <h4 class="text-sm font-semibold text-gray-300 mb-2">已添加的自定义引擎 ({{ (settings.customEngines || []).length }})</h4>
              <div v-if="(settings.customEngines || []).length === 0" class="text-xs text-gray-500 py-3 text-center bg-gray-900/30 rounded-xl border border-white/5">
                暂无自定义搜索引擎
              </div>
              <div v-else class="space-y-2">
                <div
                  v-for="(eng, idx) in settings.customEngines"
                  :key="eng.name + idx"
                  class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-gray-700/30 border border-white/5"
                >
                  <div class="min-w-0">
                    <div class="text-xs font-medium text-white truncate">{{ eng.name }}</div>
                    <div class="text-[11px] text-gray-400 truncate">{{ eng.url }}</div>
                  </div>
                  <button
                    type="button"
                    @click="removeCustomEngine(idx)"
                    class="px-2 py-1 rounded-lg text-xs text-red-400 hover:bg-red-500/20 transition-colors flex-shrink-0"
                  >
                    删除
                  </button>
                </div>
              </div>
            </div>

            <!-- 内置列表 -->
            <div>
              <h4 class="text-sm font-semibold text-gray-300 mb-2">内置搜索引擎</h4>
              <div class="flex flex-wrap gap-2">
                <span
                  v-for="eng in builtinEngines"
                  :key="eng.name"
                  class="px-2.5 py-1 rounded-lg bg-gray-700/30 border border-white/5 text-xs text-gray-300"
                >
                  {{ eng.name }}
                </span>
              </div>
            </div>
          </template>
        </div>

        <!-- 底部操作栏 -->
        <div class="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-white/10 flex-shrink-0">
          <button
            type="button"
            @click="resetDefaultSettings"
            class="px-3 py-2 rounded-xl text-xs text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            恢复默认
          </button>
          <div class="flex gap-2">
            <button
              type="button"
              @click="cancelAndRestore"
              class="px-4 py-2 rounded-xl text-xs sm:text-sm bg-gray-700/50 hover:bg-gray-700 text-gray-300 transition-colors"
            >
              取消还原
            </button>
            <button
              type="button"
              @click="saveAndClose"
              class="px-5 py-2 rounded-xl text-xs sm:text-sm bg-gradient-to-r from-primary to-primary-to text-white font-medium shadow-lg shadow-primary/30 hover:opacity-95 transition-all"
            >
              保存设置
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch } from 'vue'
import { useTheme } from '../composables/useTheme'
import { searchEngines as builtinEngines } from '../data'
import { isSafeHttpUrl } from '../utils/categories'
import { FLAT_THEME_PRESETS, GLASS_THEME_PRESETS, THEME_PRESET_MAP, hexToRgba } from '../utils/themePresets'

const props = defineProps({
  show: Boolean,
  initialTab: {
    type: String,
    default: 'appearance'
  }
})

const emit = defineEmits(['close', 'saved'])

const {
  settings,
  PRESET_COLORS,
  handleBackgroundUpload,
  resetBackground,
  setDefaultBackground,
  selectThemePreset,
  clearThemePreset,
  resetDefaultSettings
} = useTheme()

const activeTab = ref('appearance')
const presetCategory = ref('glass')
const customColor = ref('#9333ea')
const snapshot = ref(null)
const engineError = ref('')
const newEngine = reactive({ name: '', url: '' })

const displayedPresets = computed(() => {
  return presetCategory.value === 'flat' ? FLAT_THEME_PRESETS : GLASS_THEME_PRESETS
})

const isPreviewDark = computed(() => {
  if (settings.value.mode === 'auto') {
    return typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  }
  return settings.value.mode === 'dark'
})

const pickClassicColor = (key) => {
  clearThemePreset()
  settings.value.primaryColor = key
}

const pickCustomHexColor = () => {
  clearThemePreset()
  settings.value.primaryColor = customColor.value
}

const tabs = [
  { id: 'appearance', label: '外观主题' },
  { id: 'layout', label: '布局与站点' },
  { id: 'engines', label: '搜索引擎' }
]

const modes = [
  { value: 'auto', label: '自动' },
  { value: 'dark', label: '深色' },
  { value: 'light', label: '浅色' }
]

const densityOptions = [
  { value: 'compact', label: '紧凑', desc: '更多列数' },
  { value: 'normal', label: '标准', desc: '均衡舒适' },
  { value: 'comfortable', label: '宽松', desc: '大间距' }
]

const glassLevels = [
  { value: 0, label: '无' },
  { value: 35, label: '低' },
  { value: 65, label: '中' },
  { value: 100, label: '高' }
]

watch(() => props.show, (visible) => {
  if (visible) {
    snapshot.value = JSON.parse(JSON.stringify(settings.value))
    activeTab.value = props.initialTab || 'appearance'
    const currentPreset = settings.value.themePreset ? THEME_PRESET_MAP[settings.value.themePreset] : null
    if (currentPreset) {
      presetCategory.value = currentPreset.surface === 'flat' ? 'flat' : 'glass'
    }
    engineError.value = ''
  }
})

watch(() => settings.value.primaryColor, (newVal) => {
  if (typeof newVal === 'string' && newVal.startsWith('#')) {
    customColor.value = newVal
  }
})

const handleFileChange = (e) => {
  const file = e.target.files[0]
  if (file) {
    handleBackgroundUpload(file)
  }
}

const addCustomEngine = () => {
  engineError.value = ''
  const name = newEngine.name.trim()
  const url = newEngine.url.trim()
  if (!name || !url) {
    engineError.value = '请填写搜索引擎名称和搜索地址'
    return
  }
  const urlToValidate = url.replace(/\{query\}/g, 'test')
  if (!isSafeHttpUrl(urlToValidate)) {
    engineError.value = '搜索地址必须以 http:// 或 https:// 开头'
    return
  }
  if (!Array.isArray(settings.value.customEngines)) {
    settings.value.customEngines = []
  }
  if (settings.value.customEngines.some(e => e.name === name)) {
    engineError.value = '已存在同名的自定义搜索引擎'
    return
  }
  settings.value.customEngines.push({ name, url })
  newEngine.name = ''
  newEngine.url = ''
}

const removeCustomEngine = (idx) => {
  settings.value.customEngines.splice(idx, 1)
}

const cancelAndRestore = () => {
  if (snapshot.value) {
    settings.value = snapshot.value
    snapshot.value = null
  }
  emit('close')
}

const saveAndClose = () => {
  snapshot.value = null
  emit('saved')
  emit('close')
}
</script>
