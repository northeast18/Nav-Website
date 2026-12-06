<template>
  <BaseModal :show="show" title="数据备份与恢复" max-width="max-w-lg" @close="$emit('close')">
    <template #icon>
      <span class="w-1 h-6 bg-gradient-to-b from-cyan-400 to-blue-500 rounded-full shadow-lg shadow-cyan-500/50"></span>
    </template>

    <!-- Tab 切换 -->
    <div class="flex bg-gray-100 dark:bg-gray-900/60 p-1 rounded-xl mb-4">
      <button
        type="button"
        @click="activeTab = 'export'"
        class="flex-1 py-2 text-xs sm:text-sm font-medium rounded-lg transition-all"
        :class="activeTab === 'export' ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'"
      >
        导出 JSON 备份
      </button>
      <button
        type="button"
        @click="activeTab = 'import'"
        class="flex-1 py-2 text-xs sm:text-sm font-medium rounded-lg transition-all"
        :class="activeTab === 'import' ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'"
      >
        导入 / 恢复备份
      </button>
    </div>

    <!-- Tab 1: 导出 -->
    <div v-if="activeTab === 'export'" class="space-y-4">
      <div class="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
        <span>选择要导出的分类（已选 {{ selectedExportCategories.length }} / {{ exportableCategories.length }}）</span>
        <div class="flex gap-2">
          <button type="button" @click="selectAllExport" class="text-primary hover:underline">全选</button>
          <button type="button" @click="selectedExportCategories = []" class="text-gray-400 hover:underline">清空</button>
        </div>
      </div>

      <div class="max-h-52 overflow-y-auto space-y-1.5 p-2 rounded-xl bg-gray-50 dark:bg-gray-900/40 border border-black/5 dark:border-white/5 custom-scrollbar">
        <label
          v-for="cat in exportableCategories"
          :key="cat.category"
          class="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white dark:hover:bg-gray-800/60 cursor-pointer transition-colors"
        >
          <div class="flex items-center gap-2 min-w-0">
            <input
              v-model="selectedExportCategories"
              :value="cat.category"
              type="checkbox"
              class="w-4 h-4 rounded border-gray-300 dark:border-white/10 text-primary focus:ring-primary/50"
            >
            <span class="text-sm text-gray-800 dark:text-gray-200 truncate">{{ cat.category }}</span>
            <span v-if="cat.isPublic === false" class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500">私密</span>
          </div>
          <span class="text-xs text-gray-400 flex-shrink-0">{{ cat.items.length }} 个</span>
        </label>
      </div>

      <label class="flex items-center gap-2 p-3 rounded-xl bg-gray-50 dark:bg-gray-900/40 border border-black/5 dark:border-white/5 cursor-pointer">
        <input
          v-model="includePreferences"
          type="checkbox"
          class="w-4 h-4 rounded border-gray-300 dark:border-white/10 text-primary focus:ring-primary/50"
        >
        <span class="text-xs sm:text-sm text-gray-700 dark:text-gray-300">同时导出外观、布局与自定义搜索引擎偏好</span>
      </label>

      <div class="flex items-center justify-between pt-2">
        <span class="text-xs text-gray-500 dark:text-gray-400">
          预计导出 <strong class="text-primary">{{ exportWebsiteCount }}</strong> 个网站
        </span>
        <button
          type="button"
          :disabled="exportWebsiteCount === 0 && !includePreferences"
          @click="downloadBackup"
          class="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-600 hover:to-blue-600 text-white text-sm font-medium shadow-lg shadow-cyan-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
        >
          下载 JSON 备份
        </button>
      </div>
    </div>

    <!-- Tab 2: 导入 / 恢复 -->
    <div v-else class="space-y-4">
      <div
        @dragover.prevent="isDragging = true"
        @dragleave.prevent="isDragging = false"
        @drop.prevent="handleFileDrop"
        @click="$refs.jsonInput.click()"
        class="border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all"
        :class="isDragging ? 'border-primary bg-primary/10' : 'border-gray-300 dark:border-white/15 hover:border-primary/60 bg-gray-50/50 dark:bg-gray-900/30'"
      >
        <input
          ref="jsonInput"
          type="file"
          accept=".json,application/json"
          class="hidden"
          @change="handleFileSelect"
        >
        <svg class="w-10 h-10 mx-auto mb-2 text-primary/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3-3m0 0l3 3m-3-3v12" />
        </svg>
        <p class="text-sm font-medium text-gray-700 dark:text-gray-200">点击或拖拽 JSON 备份文件到这里</p>
        <p class="text-xs text-gray-400 mt-1">支持 Nav-Website 标准备份 JSON 及 Sun-Panel 导出格式</p>
      </div>

      <div v-if="parseError" class="p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/40 text-xs text-red-600 dark:text-red-400">
        {{ parseError }}
      </div>

      <!-- 解析预览 -->
      <div v-if="parsedBackup" class="space-y-3 p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-black/5 dark:border-white/10">
        <div class="flex items-center justify-between text-xs">
          <span class="px-2 py-0.5 rounded-full bg-primary/15 text-primary font-medium">{{ parsedBackup.formatLabel }}</span>
          <span class="text-gray-500 dark:text-gray-400">
            共 {{ parsedBackup.categories.length }} 个分类，{{ parsedBackup.websites.length }} 个网站
          </span>
        </div>

        <div class="max-h-36 overflow-y-auto space-y-1 custom-scrollbar">
          <label
            v-for="cat in parsedBackup.categories"
            :key="cat"
            class="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-white dark:hover:bg-gray-800/60 cursor-pointer text-xs"
          >
            <div class="flex items-center gap-2">
              <input
                v-model="selectedImportCategories"
                :value="cat"
                type="checkbox"
                class="w-3.5 h-3.5 rounded border-gray-300 dark:border-white/10 text-primary"
              >
              <span class="text-gray-800 dark:text-gray-200">{{ cat }}</span>
            </div>
            <span class="text-gray-400">{{ countInParsedCategory(cat) }} 个</span>
          </label>
        </div>

        <label
          v-if="parsedBackup.preferences"
          class="flex items-center gap-2 pt-2 border-t border-black/5 dark:border-white/10 cursor-pointer text-xs text-gray-700 dark:text-gray-300"
        >
          <input v-model="restorePreferences" type="checkbox" class="w-3.5 h-3.5 rounded text-primary">
          <span>同步恢复备份中的外观、布局与搜索引擎偏好</span>
        </label>

        <button
          type="button"
          :disabled="isImporting || filteredImportWebsites.length === 0"
          @click="runImport"
          class="w-full py-2.5 rounded-xl bg-gradient-to-r from-primary to-primary-to text-white text-sm font-medium shadow-lg shadow-primary/25 disabled:opacity-50 transition-all"
        >
          {{ isImporting ? '正在导入...' : `开始导入 (${filteredImportWebsites.length} 个网站)` }}
        </button>
      </div>

      <!-- 导入结果 -->
      <div v-if="importResult" class="p-3.5 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800/40 text-xs space-y-1">
        <div class="font-semibold text-green-700 dark:text-green-300">{{ importResult.message }}</div>
        <div v-if="importResult.errors && importResult.errors.length > 0" class="max-h-24 overflow-y-auto text-amber-600 dark:text-amber-300 space-y-0.5 pt-1">
          <div v-for="(err, idx) in importResult.errors.slice(0, 10)" :key="idx">
            · {{ err.name }}: {{ err.error }}
          </div>
          <div v-if="importResult.errors.length > 10">... 其余 {{ importResult.errors.length - 10 }} 条已省略</div>
        </div>
      </div>

      <!-- 快捷入口 -->
      <div class="pt-2 border-t border-black/5 dark:border-white/10 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
        <span>需要从 Chrome / Edge 导出的 HTML 导入？</span>
        <button
          type="button"
          @click="$emit('open-html-import')"
          class="text-primary hover:underline font-medium"
        >
          打开浏览器 HTML 书签导入 →
        </button>
      </div>
    </div>
  </BaseModal>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import BaseModal from './BaseModal.vue'
import { buildBackupPayload, parseBackupImport } from '../../utils/categories'

const props = defineProps({
  show: Boolean,
  navItems: {
    type: Array,
    default: () => []
  },
  getAuthHeaders: {
    type: Function,
    default: null
  },
  preferences: {
    type: Object,
    default: null
  }
})

const emit = defineEmits(['close', 'refresh', 'open-html-import', 'apply-preferences'])

const activeTab = ref('export')
const selectedExportCategories = ref([])
const includePreferences = ref(true)

const isDragging = ref(false)
const parseError = ref('')
const parsedBackup = ref(null)
const selectedImportCategories = ref([])
const restorePreferences = ref(true)
const isImporting = ref(false)
const importResult = ref(null)

const exportableCategories = computed(() => {
  return (props.navItems || []).filter(cat => cat && cat.category)
})

const exportWebsiteCount = computed(() => {
  const selected = new Set(selectedExportCategories.value)
  return exportableCategories.value
    .filter(cat => selected.has(cat.category))
    .reduce((sum, cat) => sum + (cat.items?.length || 0), 0)
})

const selectAllExport = () => {
  selectedExportCategories.value = exportableCategories.value.map(c => c.category)
}

watch(() => props.show, (visible) => {
  if (visible) {
    selectAllExport()
    parseError.value = ''
    parsedBackup.value = null
    importResult.value = null
  }
})

const downloadBackup = () => {
  const payload = buildBackupPayload(
    exportableCategories.value,
    selectedExportCategories.value,
    includePreferences.value ? props.preferences : null
  )
  const jsonText = JSON.stringify(payload, null, 2)
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const today = new Date().toISOString().slice(0, 10)
  a.href = url
  a.download = `nav-backup-${today}.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

const loadJsonFile = async (file) => {
  parseError.value = ''
  importResult.value = null
  parsedBackup.value = null
  if (!file) return
  try {
    const text = await file.text()
    const parsed = parseBackupImport(text)
    if (parsed.websites.length === 0) {
      parseError.value = '备份文件中未找到合法的 http/https 网站链接'
      return
    }
    parsedBackup.value = parsed
    selectedImportCategories.value = [...parsed.categories]
    restorePreferences.value = Boolean(parsed.preferences)
  } catch (err) {
    parseError.value = err.message || '解析备份文件失败'
  }
}

const handleFileSelect = (e) => {
  const file = e.target.files?.[0]
  loadJsonFile(file)
  e.target.value = ''
}

const handleFileDrop = (e) => {
  isDragging.value = false
  const file = e.dataTransfer?.files?.[0]
  loadJsonFile(file)
}

const countInParsedCategory = (cat) => {
  if (!parsedBackup.value) return 0
  return parsedBackup.value.websites.filter(w => w.category === cat).length
}

const filteredImportWebsites = computed(() => {
  if (!parsedBackup.value) return []
  const allowed = new Set(selectedImportCategories.value)
  return parsedBackup.value.websites.filter(w => allowed.has(w.category))
})

const runImport = async () => {
  if (filteredImportWebsites.value.length === 0) return

  let authHeaders = {}
  if (props.getAuthHeaders) {
    authHeaders = await props.getAuthHeaders()
    if (!authHeaders) return
  }

  isImporting.value = true
  importResult.value = null
  parseError.value = ''

  try {
    const response = await fetch('/api/websites/batch-import', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify({
        websites: filteredImportWebsites.value
      })
    })
    const result = await response.json()
    if (!response.ok) {
      parseError.value = result.error || result.message || `导入失败 (${response.status})`
      return
    }
    importResult.value = result
    if (restorePreferences.value && parsedBackup.value?.preferences) {
      emit('apply-preferences', parsedBackup.value.preferences)
    }
    emit('refresh')
  } catch (err) {
    parseError.value = '导入请求失败: ' + err.message
  } finally {
    isImporting.value = false
  }
}
</script>

