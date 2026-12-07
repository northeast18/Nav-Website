<template>
  <div class="min-h-screen relative overflow-hidden flex flex-col transition-colors duration-500">
    
    <!-- ✅ 动态背景图 (由主题控制) -->
    <div 
      class="fixed inset-0 bg-cover bg-center pointer-events-none transition-all duration-700"
      style="background-image: var(--bg-image); opacity: var(--bg-opacity); filter: saturate(var(--bg-saturation)) brightness(var(--bg-brightness, 100%)); mix-blend-mode: overlay;"
    ></div>
    
    <!-- 这一层是加深遮罩，防止背景太亮导致文字看不清 -->
    <div class="fixed inset-0 pointer-events-none transition-colors duration-500" style="background: var(--page-overlay);"></div>
    
    <div class="relative z-10 flex-1 flex flex-col items-center py-4 sm:py-8 px-2 sm:px-4">
      
      <!-- 1. 顶部导航栏 -->
      <header class="w-full max-w-6xl mb-3 sm:mb-4 z-[45] relative">
        <TopBar
          :is-edit-mode="isCategoryEditModeActive"
          :sync-status="syncStatus"
          :is-auto-filling="isAutoFilling"
          :is-admin-base-mode="isAdminBaseMode"
          :is-batch-mode="isBatchMode"
          :layout="themeSettings.layout"
          :site-title="themeSettings.siteTitle"
          @open-sync="showSyncModal = true"
          @open-theme="openThemeModal('appearance')"
          @open-password-management="openPasswordModalWithTab()"
          @toggle-admin-base-mode="toggleAdminBaseMode"
          @toggle-edit="toggleCategoryEditMode"
          @open-import="showBookmarkImport = true"
          @open-backup="showBackupModal = true"
          @toggle-batch="toggleBatchMode"
          @toggle-mobile-sidebar="showMobileSidebar = !showMobileSidebar"
          @open-add-website="openAddWebsiteModal"
          @auto-fill-icons="autoFillIcons"
        />

        <!-- 站长底座模式状态提示条 -->
        <div
          v-if="isAdminBaseMode"
          class="mb-2.5 mx-2 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 backdrop-blur-md flex items-center justify-between gap-2 text-xs text-amber-700 dark:text-amber-300"
        >
          <div class="flex items-center gap-1.5">
            <svg class="w-4 h-4 text-amber-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            <span><strong>站长底座模式</strong>：当前增删改网站与分类将直接作用于<strong>全局公共底座</strong>（所有用户生效）</span>
          </div>
          <button
            @click="toggleAdminBaseMode"
            class="px-2 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-200 font-medium whitespace-nowrap transition-colors"
          >
            退出底座模式
          </button>
        </div>

        <!-- 顶部导航模式：CF-Navs 风格紧凑单行横向滚动栏（分割下拉按钮 + 外置防裁剪悬浮二级菜单） / 编辑态平铺分类 -->
        <nav v-if="themeSettings.layout !== 'sidebar'" ref="topNavShellRef" class="top-nav-shell w-fit max-w-full mx-auto" aria-label="分类导航">
          <button
            v-if="!isCategoryEditModeActive && canScrollNavLeft"
            type="button"
            class="top-nav-scroll-btn hidden sm:inline-flex"
            @click="scrollTopNav(-1)"
            aria-label="向左滚动分类"
            title="向左滚动"
          >
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          <div
            ref="topNavTrackRef"
            class="top-nav-track"
            :class="{ 'is-wrapping': isCategoryEditModeActive }"
            @scroll="handleTopNavTrackScroll"
            @wheel="handleTopNavWheel"
          >
            <!-- 常用按钮 -->
            <div
              class="top-nav-group"
              :class="{ 'is-active': activeCategory === 'frequent' }"
            >
              <button
                type="button"
                @click="selectTopCategory('frequent')"
                class="top-nav-item"
                :aria-current="activeCategory === 'frequent' ? 'page' : undefined"
              >
                <span>常用</span>
                <small class="top-nav-count">{{ frequentCount }}</small>
              </button>
            </div>

            <!-- 我的收藏按钮 -->
            <div
              class="top-nav-group"
              :class="{ 'is-active': activeCategory === 'favorites' }"
            >
              <button
                type="button"
                @click="selectTopCategory('favorites')"
                class="top-nav-item"
                :aria-current="activeCategory === 'favorites' ? 'page' : undefined"
              >
                <svg class="w-3 h-3 flex-shrink-0" :class="activeCategory === 'favorites' ? 'fill-current' : 'fill-none'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                </svg>
                <span>我的收藏</span>
                <small v-if="favoritesCount > 0" class="top-nav-count">{{ favoritesCount }}</small>
              </button>
            </div>

            <!-- 分类编辑模式：平铺展示所有分类并支持拖拽排序/重命名/删除 -->
            <template v-if="isCategoryEditModeActive">
              <div
                v-for="(item, index) in sortedNavItems"
                :key="item.category"
                draggable="true"
                @dragstart="onCategoryDragStart($event, index)"
                @dragend="onCategoryDragEnd"
                @dragover.prevent="onCategoryDragOver"
                @dragenter="onCategoryDragEnter($event, index)"
                @dragleave="onCategoryDragLeave"
                @drop="onCategoryDrop($event, index)"
                @click="handleCategoryClick(item)"
                class="top-nav-group px-2 gap-1 cursor-grab"
                :class="[
                  activeCategory === item.category
                    ? (item.category === '私密' ? 'is-private-active' : 'is-active')
                    : 'border-[var(--nav-item-border)] bg-[var(--nav-item-bg)]',
                  draggingCategoryIndex === index ? 'opacity-30 scale-95' : ''
                ]"
              >
                <svg class="w-3 h-3 opacity-60 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 8h16M4 16h16" />
                </svg>
                <svg v-if="item.category === '私密' || item.isPublic === false" class="w-3 h-3 flex-shrink-0" :class="activeCategory === item.category ? 'fill-current' : 'fill-none'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                <span class="text-[12.5px] font-medium whitespace-nowrap">{{ item.category }}</span>

                <button
                  type="button"
                  @click.stop="editCategory(item.category)"
                  @mousedown.stop
                  class="ml-0.5 p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/15 transition-colors"
                  title="重命名分类"
                >
                  <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                </button>
                <button
                  type="button"
                  @click.stop="deleteCategory(item.category)"
                  @mousedown.stop
                  class="p-0.5 rounded hover:bg-red-500/25 transition-colors text-red-400"
                  title="删除分类"
                >
                  <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <!-- 新建分类按钮 -->
              <button
                type="button"
                @click="createNewCategory"
                class="top-nav-group px-2.5 gap-1 border-dashed border-emerald-500/50 text-emerald-500 dark:text-emerald-400 hover:bg-emerald-500/15 text-[12.5px] font-medium whitespace-nowrap cursor-pointer"
              >
                <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
                </svg>
                <span>新建</span>
              </button>
            </template>

            <!-- 常规模式：显示一级标题 + 数量徽标，有子分类时带分割下拉按钮 -->
            <template v-else>
              <div
                v-for="groupNode in categoryTree"
                :key="groupNode.group"
                class="top-nav-group"
                :class="[
                  isGroupActive(groupNode)
                    ? (groupNode.group === '私密' ? 'is-private-active' : 'is-active')
                    : '',
                  openTopSubmenuGroup === groupNode.group ? 'is-open' : '',
                  dragOverCategoryTarget === getGroupDropTarget(groupNode) ? 'ring-2 ring-cyan-400' : ''
                ]"
              >
                <button
                  type="button"
                  @click="handleGroupClick(groupNode)"
                  @dragover.prevent="onCategoryDropTargetOver($event, getGroupDropTarget(groupNode))"
                  @dragleave="dragOverCategoryTarget = ''"
                  @drop="onCardDropToCategory($event, getGroupDropTarget(groupNode))"
                  class="top-nav-item"
                  :aria-current="isGroupActive(groupNode) ? 'page' : undefined"
                >
                  <svg
                    v-if="groupNode.isAllPrivate"
                    class="w-3 h-3 flex-shrink-0"
                    :class="isGroupActive(groupNode) ? 'fill-current' : 'fill-none'"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                  <span>{{ groupNode.group }}</span>
                  <small class="top-nav-count">{{ getGroupBadgeCount(groupNode) }}</small>
                </button>

                <!-- 分割下拉按钮（仅当存在二级子分类时展示） -->
                <button
                  v-if="groupNode.hasChildren"
                  type="button"
                  class="top-nav-toggle"
                  :aria-expanded="openTopSubmenuGroup === groupNode.group"
                  :aria-label="`${openTopSubmenuGroup === groupNode.group ? '收起' : '展开'} ${groupNode.group} 子分类`"
                  @click.stop="toggleTopSubmenu(groupNode, $event)"
                >
                  <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                    <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd" />
                  </svg>
                </button>
              </div>
            </template>
          </div>

          <button
            v-if="!isCategoryEditModeActive && canScrollNavRight"
            type="button"
            class="top-nav-scroll-btn hidden sm:inline-flex"
            @click="scrollTopNav(1)"
            aria-label="向右滚动分类"
            title="向右滚动"
          >
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
            </svg>
          </button>

          <!-- 悬浮二级子分类弹窗（放在横向滚动容器外，避免被 overflow-x 裁剪） -->
          <div
            v-if="!isCategoryEditModeActive && openTopSubmenuNode && openTopSubmenuNode.hasChildren"
            class="top-nav-submenu custom-scrollbar"
            :style="{ left: `${topSubmenuLeft}px` }"
            role="menu"
            :aria-label="`${openTopSubmenuNode.group} 子分类`"
          >
            <button
              v-for="subCat in openTopSubmenuNode.subCategories"
              :key="subCat.category"
              type="button"
              role="menuitem"
              @click="handleSubCategoryClick(subCat)"
              @dragover.prevent="onCategoryDropTargetOver($event, subCat.category)"
              @dragleave="dragOverCategoryTarget = ''"
              @drop="onCardDropToCategory($event, subCat.category)"
              class="top-nav-submenu-item"
              :class="[
                activeCategory === subCat.category ? 'is-active' : '',
                dragOverCategoryTarget === subCat.category ? 'ring-2 ring-cyan-400' : ''
              ]"
            >
              <span class="flex items-center gap-1.5 min-w-0">
                <svg v-if="subCat.isPublic === false" class="w-3 h-3 text-amber-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                <span class="truncate">{{ subCat.subLabel }}</span>
              </span>
              <small class="top-nav-count flex-shrink-0">{{ subCat.items.length }}</small>
            </button>
          </div>
        </nav>
      </header>

      <!-- 主体工作区：侧边栏模式时左右分栏，顶部模式时居中 -->
      <div
        class="w-full flex-1"
        :class="themeSettings.layout === 'sidebar' ? 'max-w-7xl mx-auto flex gap-4 sm:gap-6 items-start' : 'flex flex-col items-center'"
      >
        <!-- 左侧边栏（桌面端常驻 + 移动端抽屉） -->
        <aside
          v-if="themeSettings.layout === 'sidebar'"
          class="hidden md:flex flex-col w-56 flex-shrink-0 rounded-2xl bg-white/50 dark:bg-gray-900/55 border border-black/10 dark:border-white/10 backdrop-blur-xl p-3 space-y-1.5 sticky top-4 max-h-[82vh] overflow-y-auto custom-scrollbar"
        >
          <div class="px-2 py-1.5 text-xs font-bold text-gray-800 dark:text-white truncate border-b border-black/5 dark:border-white/10 mb-1">
            {{ themeSettings.siteTitle || '我的私人导航' }}
          </div>
          <button
            @click="selectTopCategory('frequent')"
            class="w-full px-3 py-2 rounded-xl text-xs font-medium text-left flex items-center justify-between gap-2 transition-all"
            :class="activeCategory === 'frequent' ? 'bg-primary text-white shadow-md' : 'text-gray-700 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/10'"
          >
            <span>常用</span>
            <small class="text-[11px] opacity-65">{{ frequentCount }}</small>
          </button>
          <button
            @click="selectTopCategory('favorites')"
            class="w-full px-3 py-2 rounded-xl text-xs font-medium text-left flex items-center justify-between gap-2 transition-all"
            :class="activeCategory === 'favorites' ? 'bg-primary text-white shadow-md' : 'text-gray-700 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/10'"
          >
            <span>我的收藏</span>
            <small v-if="favoritesCount > 0" class="text-[11px] opacity-65">{{ favoritesCount }}</small>
          </button>

          <div class="pt-1 border-t border-black/5 dark:border-white/10 space-y-1">
            <div v-for="groupNode in categoryTree" :key="groupNode.group" class="space-y-0.5">
              <!-- 无子分类的平级项 -->
              <div
                v-if="!groupNode.hasChildren"
                @click="handleCategoryClick(groupNode.categories[0])"
                @dragover.prevent="onCategoryDropTargetOver($event, getGroupDropTarget(groupNode))"
                @dragleave="dragOverCategoryTarget = ''"
                @drop="onCardDropToCategory($event, getGroupDropTarget(groupNode))"
                class="w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-1 cursor-pointer transition-all"
                :class="[
                  activeCategory === groupNode.categories[0].category ? 'bg-primary text-white shadow-md' : 'text-gray-700 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/10',
                  dragOverCategoryTarget === getGroupDropTarget(groupNode) ? 'ring-2 ring-cyan-400' : ''
                ]"
              >
                <span class="truncate">{{ groupNode.group }}</span>
                <span v-if="isCategoryEditModeActive" class="flex items-center gap-1 flex-shrink-0">
                  <button @click.stop="editCategory(groupNode.categories[0].category)" class="hover:text-cyan-300" title="重命名">✎</button>
                  <button @click.stop="deleteCategory(groupNode.categories[0].category)" class="hover:text-red-400" title="删除">✕</button>
                </span>
                <small v-else class="text-[11px] opacity-65 flex-shrink-0">{{ getGroupBadgeCount(groupNode) }}</small>
              </div>

              <!-- 含二级子分类的可折叠分组 -->
              <template v-else>
                <button
                  @click="toggleSidebarGroup(groupNode)"
                  class="w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-1 transition-all"
                  :class="isGroupActive(groupNode) ? 'bg-primary/20 text-primary dark:text-white' : 'text-gray-700 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/10'"
                >
                  <span class="truncate">{{ groupNode.group }}</span>
                  <span class="flex items-center gap-1.5 flex-shrink-0">
                    <small class="text-[11px] font-normal opacity-65">{{ getGroupBadgeCount(groupNode) }}</small>
                    <svg
                      class="w-3.5 h-3.5 transition-transform"
                      :class="expandedGroups.has(groupNode.group) ? 'rotate-180' : ''"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                    </svg>
                  </span>
                </button>
                <div v-if="expandedGroups.has(groupNode.group)" class="pl-3 space-y-0.5">
                  <div
                    v-for="subCat in groupNode.subCategories"
                    :key="subCat.category"
                    @click="handleCategoryClick(subCat)"
                    @dragover.prevent="onCategoryDropTargetOver($event, subCat.category)"
                    @dragleave="dragOverCategoryTarget = ''"
                    @drop="onCardDropToCategory($event, subCat.category)"
                    class="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-1 cursor-pointer transition-all"
                    :class="[
                      activeCategory === subCat.category ? 'bg-primary text-white shadow-sm' : 'text-gray-600 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/10',
                      dragOverCategoryTarget === subCat.category ? 'ring-2 ring-cyan-400' : ''
                    ]"
                  >
                    <span class="truncate">{{ subCat.subLabel }}</span>
                    <span v-if="isCategoryEditModeActive" class="flex items-center gap-1 flex-shrink-0">
                      <button @click.stop="editCategory(subCat.category)" class="hover:text-cyan-300" title="重命名">✎</button>
                      <button @click.stop="deleteCategory(subCat.category)" class="hover:text-red-400" title="删除">✕</button>
                    </span>
                    <small v-else class="text-[11px] opacity-65 flex-shrink-0">{{ subCat.items.length }}</small>
                  </div>
                </div>
              </template>
            </div>
          </div>

          <button
            v-if="isCategoryEditModeActive"
            @click="createNewCategory"
            class="w-full mt-2 py-1.5 rounded-xl border border-dashed border-green-500/50 text-green-400 text-xs hover:bg-green-500/15 transition-colors"
          >
            + 新建分类
          </button>
        </aside>

        <!-- 移动端侧边栏抽屉 -->
        <div
          v-if="themeSettings.layout === 'sidebar' && showMobileSidebar"
          class="fixed inset-0 z-50 md:hidden flex"
          @click.self="showMobileSidebar = false"
        >
          <div class="fixed inset-0 bg-black/60 backdrop-blur-sm pointer-events-none"></div>
          <div class="relative z-10 w-64 max-w-[80vw] h-full bg-white dark:bg-gray-900 border-r border-white/10 p-4 overflow-y-auto space-y-1.5">
            <div class="flex items-center justify-between pb-2 mb-2 border-b border-black/10 dark:border-white/10">
              <span class="font-bold text-sm text-gray-900 dark:text-white truncate">{{ themeSettings.siteTitle || '我的私人导航' }}</span>
              <button @click="showMobileSidebar = false" class="p-1 text-gray-400 hover:text-white">✕</button>
            </div>
            <button @click="selectTopCategory('frequent'); showMobileSidebar = false" class="w-full px-3 py-2 rounded-xl text-xs text-left flex items-center justify-between" :class="activeCategory === 'frequent' ? 'bg-primary text-white' : 'text-gray-700 dark:text-gray-300'"><span>常用</span><small class="opacity-65">{{ frequentCount }}</small></button>
            <button @click="selectTopCategory('favorites'); showMobileSidebar = false" class="w-full px-3 py-2 rounded-xl text-xs text-left flex items-center justify-between" :class="activeCategory === 'favorites' ? 'bg-primary text-white' : 'text-gray-700 dark:text-gray-300'"><span>我的收藏</span><small v-if="favoritesCount > 0" class="opacity-65">{{ favoritesCount }}</small></button>
            <div v-for="groupNode in categoryTree" :key="groupNode.group" class="space-y-0.5 pt-1">
              <div v-if="!groupNode.hasChildren" @click="handleCategoryClick(groupNode.categories[0]); showMobileSidebar = false" class="px-3 py-2 rounded-xl text-xs cursor-pointer flex items-center justify-between" :class="activeCategory === groupNode.categories[0].category ? 'bg-primary text-white' : 'text-gray-700 dark:text-gray-300'">
                <span>{{ groupNode.group }}</span>
                <small class="opacity-65">{{ getGroupBadgeCount(groupNode) }}</small>
              </div>
              <template v-else>
                <div @click="toggleSidebarGroup(groupNode); showMobileSidebar = false" class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer flex items-center justify-between" :class="isGroupActive(groupNode) ? 'bg-primary/20 text-primary dark:text-white' : 'text-gray-500 dark:text-gray-400'">
                  <span>{{ groupNode.group }}</span>
                  <small class="font-normal opacity-65">{{ getGroupBadgeCount(groupNode) }}</small>
                </div>
                <div v-for="subCat in groupNode.subCategories" :key="subCat.category" @click="handleCategoryClick(subCat); showMobileSidebar = false" class="pl-5 pr-3 py-1.5 rounded-lg text-xs cursor-pointer flex items-center justify-between" :class="activeCategory === subCat.category ? 'bg-primary text-white' : 'text-gray-600 dark:text-gray-300'">
                  <span>{{ subCat.subLabel }}</span>
                  <small class="opacity-65">{{ subCat.items.length }}</small>
                </div>
              </template>
            </div>
          </div>
        </div>

        <!-- 主内容区（搜索框 + 卡片网格） -->
        <div class="flex-1 w-full min-w-0 flex flex-col items-center">
          <!-- 2. 搜索框 -->
          <SearchPanel
            v-model="searchQuery"
            :current-engine="currentEngine"
            :search-engines="allSearchEngines"
            :show-engine-list="showEngineList"
            @search="handleSearch"
            @open-engine-list="showEngineList = true"
            @close-engine-list="showEngineList = false"
            @select-engine="switchEngine"
            @manage-engines="openThemeModal('engines')"
          />

          <!-- 3. 内容网格 -->
          <div v-if="draggablesList.length > 0" class="w-full max-w-[64rem] grid px-1 sm:px-2 pb-12 mx-auto" :class="gridDensityClass">
            <draggable
              v-model="draggablesList"
              item-key="id"
              :disabled="!enableDrag || !isDragModeActive"
              @end="(evt) => onDragEnd(evt, activeCategory)"
              class="contents"
              :animation="300"
              ghost-class="ghost-card"
              drag-class="dragging-card"
              chosen-class="chosen-card"
            >
              <template #item="{ element: item }">
                <NavCard
                  :key="item.id || item.url"
                  :item="item"
                  :on-click="recordClick"
                  :is-favorite="isFavorite(item)"
                  :is-pinned="isPinned(item)"
                  :batch-mode="isBatchMode"
                  :selected="selectedCardIds.has(item.id)"
                  :card-density="themeSettings.cardDensity"
                  :category-badge="(activeCategory === 'nav-search' || activeCategory.startsWith('__group__:')) ? (item._categoryPath || '') : ''"
                  :show-quick-move="isDragModeActive && !isBatchMode"
                  :last-visit="lastVisitTime(item.url)"
                  @dragstart="onCardNativeDragStart(item)"
                  @dragend="onCardNativeDragEnd"
                  @toggle-favorite="toggleFavorite"
                  @toggle-select="toggleCardSelection"
                  @quick-move="openSingleMoveModal"
                  @record-visit="recordVisit"
                  @contextmenu="handleCardContextMenu"
                />
              </template>
            </draggable>

            <!-- 右键菜单 -->
            <ContextMenu
              :visible="contextMenuVisible"
              :x="contextMenuX"
              :y="contextMenuY"
              :items="contextMenuItems"
              @close="closeContextMenu"
            />
          </div>

          <!-- 空状态展示 (当前分类下无网站且不在搜索时显示) -->
          <div v-else-if="!debouncedQuery.trim()" class="w-full max-w-md mx-auto py-16 px-4 text-center">
            <div class="w-16 h-16 mx-auto mb-4 rounded-2xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10 flex items-center justify-center backdrop-blur-md shadow-sm">
              <svg v-if="activeCategory === '私密'" class="w-8 h-8 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <svg v-else-if="activeCategory === 'favorites'" class="w-8 h-8 text-yellow-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
              </svg>
              <svg v-else class="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
            </div>
            <p class="text-sm font-medium text-gray-600 dark:text-gray-300 mb-2">
              {{ activeCategory === '私密' ? '您的私密空间暂无网站' : (activeCategory === 'favorites' ? '暂无收藏的网站' : '该分类下暂无网站') }}
            </p>
            <p class="text-xs text-gray-400 dark:text-gray-500 mb-4">
              {{ activeCategory === '私密' ? '私密网站仅您登录后可见，新账号专属独立空间' : (activeCategory === 'favorites' ? '在任意卡片右键菜单中点击“收藏”即可添加到这里' : '您可以点击下方按钮添加属于您的网站') }}
            </p>
            <button
              v-if="activeCategory !== 'favorites'"
              @click="openAddWebsiteModal"
              class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium bg-primary hover:bg-primary-hover text-white transition-all shadow-lg shadow-primary/20 hover:scale-105 active:scale-95"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
              </svg>
              添加网站卡片
            </button>
          </div>
        </div>
      </div>

      <!-- 批量管理悬浮操作栏 -->
      <div
        v-if="isBatchMode"
        class="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[95vw] px-3 sm:px-4 py-2.5 rounded-2xl bg-gray-900/95 border border-white/15 backdrop-blur-xl shadow-2xl flex flex-wrap items-center justify-center gap-2 text-xs text-white"
      >
        <span class="px-2 py-1 rounded-lg bg-primary/20 text-primary font-medium">已选 {{ selectedCardIds.size }} 项</span>
        <button @click="selectAllCurrentCards" class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors">全选当前页</button>
        <button @click="selectedCardIds = new Set()" class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors">取消全选</button>
        <button
          :disabled="selectedCardIds.size === 0"
          @click="openBatchMoveModal"
          class="px-2.5 py-1.5 rounded-lg bg-blue-500/80 hover:bg-blue-500 disabled:opacity-40 transition-colors"
        >
          移动分类
        </button>
        <button
          v-if="isAdminBaseMode"
          :disabled="selectedCardIds.size === 0"
          @click="executeBatchVisibility(false)"
          class="px-2.5 py-1.5 rounded-lg bg-amber-500/80 hover:bg-amber-500 disabled:opacity-40 transition-colors"
        >
          设为私密
        </button>
        <button
          v-if="isAdminBaseMode"
          :disabled="selectedCardIds.size === 0"
          @click="executeBatchVisibility(true)"
          class="px-2.5 py-1.5 rounded-lg bg-emerald-500/80 hover:bg-emerald-500 disabled:opacity-40 transition-colors"
        >
          设为公开
        </button>
        <button
          :disabled="selectedCardIds.size === 0"
          @click="executeBatchDelete"
          class="px-2.5 py-1.5 rounded-lg bg-red-500/80 hover:bg-red-500 disabled:opacity-40 transition-colors"
        >
          批量删除
        </button>
        <button @click="toggleBatchMode" class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-gray-300 transition-colors">退出</button>
      </div>

      <!-- 拖拽控制按钮（仅在启用拖拽时显示） -->
      <div v-if="enableDrag && draggablesList.length > 0 && !isBatchMode" class="fixed bottom-20 right-4 z-30">
        <button
          @click="toggleDragMode"
          class="p-3 rounded-full transition-all duration-300 border backdrop-blur-md inline-flex items-center justify-center shadow-lg hover:shadow-xl"
          :class="isDragModeActive
            ? 'bg-gradient-to-r from-primary to-primary-to border-primary/50 text-white hover:scale-110 shadow-primary/30'
            : 'bg-white/10 border-white/20 text-gray-300 hover:text-white hover:bg-white/20 hover:scale-110'"
          :title="isDragModeActive ? '点击完成拖拽并保存排序' : '点击开始拖拽排序或跨分类移动'"
        >
          <svg v-if="!isDragModeActive" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l4-4" />
          </svg>
          <svg v-else class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
          </svg>
        </button>
      </div>
    </div>

    <!-- 4. 底部 Footer (修改了这里) -->
    <footer class="relative z-10 w-full py-6 text-center">
      <div class="flex items-center justify-center gap-4 text-sm text-gray-500">
        <!-- 友情链接按钮 -->
        <button 
          @click="showFriendModal = true"
          class="flex items-center gap-1 hover:text-primary transition-colors cursor-pointer"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"></path></svg>
          友情链接
        </button>
        
        <span class="opacity-30">|</span>
        
        <!-- 版权文字 -->
        <span>Copyright © 2026 <span class="text-gray-300">{{ themeSettings.siteTitle || '我的私人导航' }}</span></span>
      </div>
    </footer>

    <!-- 5. 友情链接弹窗 -->
    <div v-if="showFriendModal" class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto" @click.self="showFriendModal = false">
      <div class="fixed inset-0 bg-black/70 backdrop-blur-md pointer-events-none"></div>

      <div class="relative bg-white/90 dark:bg-gray-800/95 border border-gray-200 dark:border-white/10 rounded-2xl sm:rounded-3xl shadow-2xl p-4 sm:p-5 w-full max-w-md my-auto max-h-[90dvh] sm:max-h-[85dvh] overflow-y-auto transform transition-all custom-scrollbar">
        <!-- 光效背景 -->
        <div class="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-primary-to/5 rounded-2xl sm:rounded-3xl pointer-events-none"></div>

        <div class="relative z-10">
          <div class="flex justify-between items-center mb-4">
            <h3 class="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <span class="w-1 h-6 bg-gradient-to-b from-primary to-primary-to rounded-full shadow-lg shadow-primary/50"></span>
              友情链接
            </h3>
            <button @click="showFriendModal = false" class="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors p-2 hover:bg-gray-100 dark:hover:bg-white/5 rounded-xl">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
            </button>
          </div>

          <div class="grid grid-cols-3 sm:grid-cols-4 gap-1">
            <div
              v-for="(link, index) in friendLinksList"
              :key="link.id || index"
              class="relative"
              @contextmenu.prevent="handleFriendLinkContextMenu($event, link)"
            >
              <a
                :href="link.url"
                target="_blank"
                class="group relative flex flex-col items-center py-1 px-0.5 rounded-xl bg-gray-50/50 dark:bg-gray-700/30 hover:bg-primary/10 dark:hover:bg-primary/20 border border-gray-200 dark:border-white/5 hover:border-primary/40 transition-all duration-300 hover:shadow-lg hover:shadow-primary/20 hover:-translate-y-1 overflow-hidden"
              >
                <!-- 悬停背景光效 -->
                <div class="absolute inset-0 bg-gradient-to-br from-primary/0 to-primary-to/0 group-hover:from-primary/10 group-hover:to-primary-to/10 transition-all duration-500"></div>

                <!-- 图标容器 -->
                <div class="relative mb-1">
                  <div class="absolute inset-0 bg-gradient-to-br from-primary/20 to-primary-to/20 rounded-xl blur-lg opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                  <div class="relative flex h-10 w-10 items-center justify-center transition-transform duration-300 group-hover:scale-110">
                    <img
                      :src="link.icon || getIconSrc({ url: link.url })"
                      @error="handleImageError"
                      class="h-full w-full object-contain rounded-xl drop-shadow-md"
                    />
                  </div>
                </div>

                <span class="relative z-10 text-[10px] font-medium text-gray-600 dark:text-gray-300 group-hover:text-primary dark:group-hover:text-white transition-colors truncate w-full text-center">{{ link.name }}</span>
              </a>
            </div>
          </div>

          <!-- 友情链接右键菜单 -->
          <ContextMenu
            :visible="friendContextMenuVisible"
            :x="friendContextMenuX"
            :y="friendContextMenuY"
            :items="friendContextMenuItems"
            @close="closeFriendContextMenu"
          />
        </div>
      </div>
    </div>

    <!-- 6. 密码验证 / 设置专属私密密码弹窗 -->
    <div v-if="showPasswordModal" class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto" @click.self="cancelPassword">
      <div class="fixed inset-0 bg-black/70 backdrop-blur-md pointer-events-none"></div>

      <div class="relative bg-white/90 dark:bg-gray-800/95 border border-gray-200 dark:border-white/10 rounded-2xl sm:rounded-3xl shadow-2xl p-5 sm:p-8 w-full max-w-md my-auto max-h-[90dvh] sm:max-h-[85dvh] overflow-y-auto transform transition-all custom-scrollbar">
        <!-- 光效背景 -->
        <div class="absolute inset-0 bg-gradient-to-br from-red-600/5 via-transparent to-orange-600/5 rounded-2xl sm:rounded-3xl pointer-events-none"></div>

        <div class="relative z-10">
          <div class="flex justify-between items-center mb-5 sm:mb-6">
            <h3 class="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2.5">
              <svg class="w-7 h-7 text-orange-500 dark:text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <span>{{ isPrivateSetupMode ? '设置私密空间密码' : '解锁私密空间' }}</span>
            </h3>
            <button @click="cancelPassword" class="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors p-2 hover:bg-gray-100 dark:hover:bg-white/5 rounded-xl">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
            </button>
          </div>

          <div class="mb-5 p-3 rounded-xl bg-orange-500/10 border border-orange-500/20 text-xs text-orange-600 dark:text-orange-400">
            <p v-if="isPrivateSetupMode">
              💡 当前账号尚未设置专属私密密码。每个账号的私密空间互相隔离，请设置专属于您当前账号的私密密码（至少4位）：
            </p>
            <p v-else>
              🔒 请输入您当前账号的专属私密空间密码以解锁。私密内容仅您当前账号可见：
            </p>
          </div>

          <div class="space-y-4">
            <div>
              <label v-if="isPrivateSetupMode" class="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">设置密码</label>
              <input
                v-model="passwordInput"
                @keypress.enter="isPrivateSetupMode ? null : verifyPassword()"
                type="password"
                :placeholder="isPrivateSetupMode ? '请输入新私密密码（至少4位）' : '请输入私密空间密码'"
                class="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-white/10 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:border-orange-400/50 focus:ring-2 focus:ring-orange-400/20 transition-all text-sm"
                autofocus
              />
            </div>

            <div v-if="isPrivateSetupMode">
              <label class="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">确认密码</label>
              <input
                v-model="passwordConfirmInput"
                @keypress.enter="verifyPassword()"
                type="password"
                placeholder="请再次确认新私密密码"
                class="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-white/10 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:border-orange-400/50 focus:ring-2 focus:ring-orange-400/20 transition-all text-sm"
              />
            </div>

            <p v-if="passwordError" class="text-red-500 dark:text-red-400 text-xs font-medium">{{ passwordErrorMessage || '密码错误，请重试' }}</p>

            <div class="flex gap-3 pt-2">
              <button
                @click="cancelPassword"
                class="flex-1 px-4 py-2.5 bg-gray-100 dark:bg-gray-700/50 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-xl transition-colors text-xs sm:text-sm font-medium"
              >
                取消
              </button>
              <button
                @click="verifyPassword"
                class="flex-1 px-4 py-2.5 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white rounded-xl transition-all shadow-lg shadow-orange-500/30 hover:shadow-orange-500/50 text-xs sm:text-sm font-medium"
              >
                {{ isPrivateSetupMode ? '保存并解锁' : '确认解锁' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 7. 云同步弹窗 -->
    <div v-if="showSyncModal" class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto" @click.self="showSyncModal = false">
      <div class="fixed inset-0 bg-black/70 backdrop-blur-md pointer-events-none"></div>

      <div class="relative bg-white/90 dark:bg-gray-800/95 border border-gray-200 dark:border-white/10 rounded-2xl sm:rounded-3xl shadow-2xl p-5 sm:p-8 w-full max-w-md my-auto max-h-[90dvh] sm:max-h-[85dvh] overflow-y-auto transform transition-all custom-scrollbar">
        <!-- 光效背景 -->
        <div class="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-primary-to/5 rounded-2xl sm:rounded-3xl pointer-events-none"></div>

        <div class="relative z-10">
          <div class="flex justify-between items-center mb-6 sm:mb-8">
            <h3 class="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
              <svg class="w-8 h-8 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              云同步
            </h3>
            <button @click="showSyncModal = false" class="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors p-2 hover:bg-gray-100 dark:hover:bg-white/5 rounded-xl">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
            </button>
          </div>

          <!-- 未登录状态：显示登录/注册表单 -->
          <div v-if="!isLoggedIn" class="space-y-4">
            <!-- 切换登录/注册 -->
            <div class="flex gap-2 mb-6">
              <button
                @click="authMode = 'login'; authError = ''"
                :class="['flex-1 px-4 py-2 rounded-lg transition-all text-sm font-medium', authMode === 'login' ? 'bg-primary text-white' : 'bg-gray-100 dark:bg-gray-700/50 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white']"
              >
                登录
              </button>
              <button
                @click="authMode = 'register'; authError = ''"
                :class="['flex-1 px-4 py-2 rounded-lg transition-all text-sm font-medium', authMode === 'register' ? 'bg-primary text-white' : 'bg-gray-100 dark:bg-gray-700/50 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white']"
              >
                注册
              </button>
            </div>

            <!-- 错误提示 -->
            <div v-if="authError" class="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-500 dark:text-red-400 text-sm">
              {{ authError }}
            </div>

            <!-- 登录表单 -->
            <div v-if="authMode === 'login'" class="space-y-4">
              <div>
                <label class="block text-gray-500 dark:text-gray-400 text-sm mb-2">用户名</label>
                <input
                  v-model="loginUsername"
                  type="text"
                  class="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-white/10 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all"
                  placeholder="请输入用户名"
                  @keyup.enter="handleLogin"
                >
              </div>
              <div>
                <label class="block text-gray-500 dark:text-gray-400 text-sm mb-2">密码</label>
                <input
                  v-model="loginPassword"
                  type="password"
                  class="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-white/10 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all"
                  placeholder="请输入密码"
                  @keyup.enter="handleLogin"
                >
              </div>
              <button
                @click="handleLogin"
                :disabled="authLoading"
                class="w-full px-4 py-3 bg-gradient-to-r from-primary to-primary-to hover:from-primary/90 hover:to-primary-to/90 text-white rounded-xl transition-all shadow-lg shadow-primary/30 hover:shadow-primary/50 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {{ authLoading ? '登录中...' : '登录' }}
              </button>
            </div>

            <!-- 注册表单 -->
            <div v-else class="space-y-4">
              <div>
                <label class="block text-gray-500 dark:text-gray-400 text-sm mb-2">用户名（至少 3 个字符）</label>
                <input
                  v-model="registerUsername"
                  type="text"
                  class="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-white/10 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all"
                  placeholder="请输入用户名"
                  @keyup.enter="handleRegister"
                >
              </div>
              <div>
                <label class="block text-gray-500 dark:text-gray-400 text-sm mb-2">密码（至少 6 个字符）</label>
                <input
                  v-model="registerPassword"
                  type="password"
                  class="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-white/10 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all"
                  placeholder="请输入密码"
                  @keyup.enter="handleRegister"
                >
              </div>
              <button
                @click="handleRegister"
                :disabled="authLoading"
                class="w-full px-4 py-3 bg-gradient-to-r from-primary to-primary-to hover:from-primary/90 hover:to-primary-to/90 text-white rounded-xl transition-all shadow-lg shadow-primary/30 hover:shadow-primary/50 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {{ authLoading ? '注册中...' : '注册' }}
              </button>
            </div>
          </div>

          <!-- 已登录状态：显示用户信息和同步功能 -->
          <div v-else class="space-y-4">
            <!-- 用户信息卡片 -->
            <div class="mb-6 p-4 bg-gradient-to-r from-primary/10 to-primary-to/10 rounded-xl border border-primary/20">
              <div class="flex items-center gap-3">
                <div class="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-primary-to flex items-center justify-center text-white text-xl font-bold">
                  {{ currentUser?.username?.charAt(0).toUpperCase() }}
                </div>
                <div class="flex-1">
                  <p class="text-gray-900 dark:text-white font-medium">{{ currentUser?.username }}</p>
                  <p class="text-gray-500 dark:text-gray-400 text-xs">已登录</p>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    @click="openPasswordModalWithTab('account')"
                    class="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg text-xs font-medium transition-colors"
                  >
                    修改密码
                  </button>
                  <button
                    @click="handleLogout"
                    class="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 dark:text-red-400 rounded-lg text-xs transition-colors"
                  >
                    退出
                  </button>
                </div>
              </div>
            </div>

            <!-- 同步说明 -->
            <div class="mb-4 p-3 bg-primary/5 border border-primary/10 rounded-lg">
              <p class="text-primary text-sm text-center">
                请选择数据同步方式：
              </p>
            </div>

            <!-- 同步按钮 -->
            <div class="space-y-3">
              <button
                @click="syncToCloud"
                :disabled="isSyncing"
                class="w-full px-4 py-3 bg-gradient-to-r from-primary to-primary-to hover:from-primary/90 hover:to-primary-to/90 text-white rounded-xl transition-all shadow-lg shadow-primary/30 hover:shadow-primary/50 font-medium flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                <div class="text-left">
                  <div class="font-medium">{{ isSyncing ? '同步中...' : '上传到云端' }}</div>
                  <div class="text-xs opacity-75">将本地数据覆盖云端数据</div>
                </div>
              </button>

              <button
                @click="syncFromCloud"
                :disabled="isSyncing"
                class="w-full px-4 py-3 bg-gray-100 dark:bg-gray-700/50 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3-3m0 0l3 3m-3-3v12" />
                </svg>
                <div class="text-left">
                  <div class="font-medium">{{ isSyncing ? '下载中...' : '从云端恢复' }}</div>
                  <div class="text-xs opacity-75">用云端数据覆盖本地数据</div>
                </div>
              </button>
            </div>

            <p class="mt-4 text-center text-gray-500 text-xs">
              ⚠️ 两个操作会覆盖对方的数据，请谨慎选择
            </p>
          </div>
        </div>
      </div>
    </div>
    <!-- 8. 外观与布局设置中心弹窗 -->
    <ThemeModal
      :show="showThemeModal"
      :initial-tab="themeModalInitialTab"
      @close="showThemeModal = false"
      @saved="scheduleSync"
    />

    <!-- 9. 编辑网站弹窗 -->
    <div v-if="showEditModal" class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto" @click.self="showEditModal = false">
      <div class="fixed inset-0 bg-black/70 backdrop-blur-md pointer-events-none"></div>

      <div class="relative bg-white/90 dark:bg-gray-800/95 border border-gray-200 dark:border-white/10 rounded-2xl sm:rounded-3xl shadow-2xl p-4 sm:p-6 w-full max-w-md my-auto max-h-[90dvh] sm:max-h-[85dvh] flex flex-col transform transition-all">
        <!-- 光效背景 -->
        <div class="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-primary-to/5 rounded-2xl sm:rounded-3xl pointer-events-none"></div>

        <div class="relative z-10 flex flex-col max-h-full min-h-0">
          <div class="flex justify-between items-center mb-4 sm:mb-6 flex-shrink-0">
            <h3 class="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <svg class="w-6 h-6 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
              编辑网站
            </h3>
            <button @click="showEditModal = false" class="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors p-2 hover:bg-gray-100 dark:hover:bg-white/5 rounded-xl">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
            </button>
          </div>

          <div class="space-y-4 overflow-y-auto flex-1 min-h-0 pr-1 -mr-1 custom-scrollbar">
            <!-- 名称 -->
            <div>
              <label class="block text-gray-500 dark:text-gray-400 text-sm mb-2">名称</label>
              <input
                v-model="editForm.name"
                type="text"
                class="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-white/10 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all"
                placeholder="请输入网站名称"
              >
            </div>

            <!-- URL -->
            <div>
              <label class="block text-gray-500 dark:text-gray-400 text-sm mb-2">网址</label>
              <input
                v-model="editForm.url"
                type="text"
                class="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-white/10 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all"
                placeholder="https://example.com"
              >
            </div>

            <!-- 内网地址 -->
            <div>
              <label class="block text-gray-500 dark:text-gray-400 text-sm mb-2">内网地址（可选）</label>
              <input
                v-model="editForm.lanUrl"
                type="text"
                class="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-white/10 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all"
                placeholder="http://192.168.1.1"
              >
            </div>

            <!-- 描述 -->
            <div>
              <label class="block text-gray-500 dark:text-gray-400 text-sm mb-2">描述</label>
              <input
                v-model="editForm.desc"
                type="text"
                class="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-white/10 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all"
                placeholder="简短描述"
              >
            </div>

            <!-- 细粒度私密开关（站长底座模式可切换公开/私密） -->
            <div v-if="isAdminBaseMode" class="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-gray-900/40 border border-black/5 dark:border-white/5">
              <div class="flex items-center gap-2">
                <input
                  :checked="!editForm.isPublic"
                  @change="editForm.isPublic = !$event.target.checked"
                  type="checkbox"
                  id="editPrivateLink"
                  class="w-4 h-4 rounded border-gray-300 dark:border-white/10 bg-white dark:bg-gray-900/50 text-amber-500 focus:ring-amber-500/50"
                >
                <label for="editPrivateLink" class="text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
                  仅登录可见（私密链接）
                </label>
              </div>
              <span class="text-xs text-gray-400">
                {{ editForm.isPublic ? '全站公开' : '访客不可见' }}
              </span>
            </div>

            <!-- 图标配置 -->
            <div class="border-t border-black/5 dark:border-white/5 pt-4 space-y-4">
              <label class="block text-gray-700 dark:text-gray-300 text-sm font-medium">图标配置</label>
              
              <!-- Tab 切换 -->
              <div class="flex bg-gray-100 dark:bg-gray-900/50 p-1 rounded-xl">
                <button 
                  type="button" 
                  @click="editIconType = 'image'"
                  class="flex-1 py-1.5 text-xs font-medium rounded-lg transition-all"
                  :class="editIconType === 'image' ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'"
                >
                  图片链接
                </button>
                <button 
                  type="button" 
                  @click="editIconType = 'text'"
                  class="flex-1 py-1.5 text-xs font-medium rounded-lg transition-all"
                  :class="editIconType === 'text' ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'"
                >
                  文字图标
                </button>
              </div>

              <!-- 图片链接配置区 -->
              <div v-show="editIconType === 'image'" class="space-y-4">
                <div class="flex gap-2">
                  <input
                    v-model="editForm.iconUrl"
                    type="text"
                    class="flex-1 px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-white/10 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all text-sm"
                    placeholder="https://example.com/icon.png"
                  >
                  <input
                    type="file"
                    ref="fileInput"
                    class="hidden"
                    accept="image/*"
                    @change="handleFileUpload"
                  >
                  <button
                    @click="$refs.fileInput.click()"
                    :disabled="isUploading"
                    class="px-4 py-2 bg-gray-100 dark:bg-gray-700/50 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-white rounded-xl transition-all border border-gray-200 dark:border-white/10 flex items-center justify-center min-w-[5rem]"
                    title="上传本地图片"
                  >
                    <span v-if="isUploading" class="text-xs">上传中...</span>
                    <svg v-else class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                    </svg>
                  </button>
                </div>
                <div class="flex items-center gap-2">
                  <input
                    v-model="editForm.darkIcon"
                    type="checkbox"
                    id="darkIcon"
                    class="w-4 h-4 rounded border-gray-300 dark:border-white/10 bg-white dark:bg-gray-900/50 text-primary focus:ring-primary/50"
                  >
                  <label for="darkIcon" class="text-gray-500 dark:text-gray-400 text-xs cursor-pointer">图标是深色的，需要反色显示</label>
                </div>
              </div>

              <!-- 文字图标配置区 -->
              <div v-show="editIconType === 'text'" class="flex gap-4">
                <!-- 实时预览区 -->
                <div class="flex flex-col items-center justify-center border border-black/5 dark:border-white/5 bg-gray-50 dark:bg-gray-900/30 rounded-xl p-3 w-24 h-24 flex-shrink-0">
                  <span class="text-[10px] text-gray-400 dark:text-gray-500 mb-1">预览</span>
                  <div 
                    class="w-12 h-12 flex flex-col items-center justify-center font-bold shadow-md border border-white/5 select-none overflow-hidden text-center"
                    :class="editPreviewFontSizeClass"
                    :style="{
                      color: editTextIconForm.color,
                      backgroundColor: editTextIconForm.bgColor,
                      borderRadius: editTextIconForm.radius + 'px'
                    }"
                  >
                    <div v-for="(line, idx) in editPreviewLines" :key="idx">
                      {{ line }}
                    </div>
                  </div>
                </div>

                <!-- 参数编辑区 -->
                <div class="flex-1 space-y-3">
                  <!-- 图标文字 -->
                  <div>
                    <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">图标文字 (最多8个字，可换行)</label>
                    <input 
                      v-model="editTextIconForm.text" 
                      type="text" 
                      maxlength="8" 
                      class="w-full px-3 py-1.5 text-sm bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-white/10 rounded-lg text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-primary/50 focus:border-primary/50"
                      placeholder="例如：GG"
                    >
                  </div>

                  <!-- 颜色设置 -->
                  <div class="grid grid-cols-2 gap-2">
                    <div>
                      <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">文字颜色</label>
                      <div class="flex items-center gap-1.5">
                        <input v-model="editTextIconForm.color" type="color" class="w-8 h-8 rounded border-0 cursor-pointer p-0 bg-transparent flex-shrink-0">
                        <input v-model="editTextIconForm.color" type="text" class="w-full px-2 py-1 text-xs bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-white/10 rounded-lg text-gray-900 dark:text-white" placeholder="#FFFFFF">
                      </div>
                    </div>
                    <div>
                      <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">背景颜色</label>
                      <div class="flex items-center gap-1.5">
                        <input v-model="editTextIconForm.bgColor" type="color" class="w-8 h-8 rounded border-0 cursor-pointer p-0 bg-transparent flex-shrink-0">
                        <input v-model="editTextIconForm.bgColor" type="text" class="w-full px-2 py-1 text-xs bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-white/10 rounded-lg text-gray-900 dark:text-white" placeholder="#3B82F6">
                      </div>
                    </div>
                  </div>

                  <!-- 预设色彩推荐 -->
                  <div>
                    <label class="block text-[10px] text-gray-400 mb-1">推荐色彩组合</label>
                    <div class="flex flex-wrap gap-1.5">
                      <button 
                        v-for="preset in editColorPresets" 
                        :key="preset.bg"
                        type="button"
                        @click="applyEditPreset(preset)"
                        class="w-5 h-5 rounded-md border border-white/10 flex items-center justify-center hover:scale-110 active:scale-95 transition-transform"
                        :style="{ backgroundColor: preset.bg }"
                        :title="preset.name"
                      >
                        <span class="text-[8px] font-bold" :style="{ color: preset.text }">Aa</span>
                      </button>
                    </div>
                  </div>

                  <!-- 圆角滑块 -->
                  <div>
                    <div class="flex justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                      <span>圆角大小</span>
                      <span>{{ editTextIconForm.radius }}px</span>
                    </div>
                    <input 
                      v-model.number="editTextIconForm.radius" 
                      type="range" 
                      min="0" 
                      max="24" 
                      class="w-full accent-primary bg-gray-200 dark:bg-gray-700 h-1 rounded-lg cursor-pointer"
                    >
                  </div>
                </div>
              </div>
            </div>

            <!-- 按钮 -->
            <div class="flex gap-3 pt-2">
              <button
                @click="showEditModal = false"
                class="flex-1 px-4 py-3 bg-gray-100 dark:bg-gray-700/50 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-xl transition-colors"
              >
                取消
              </button>
              <button
                @click="saveEdit"
                class="flex-1 px-4 py-3 bg-gradient-to-r from-primary to-primary-to hover:from-primary/90 hover:to-primary-to/90 text-white rounded-xl transition-all shadow-lg shadow-primary/30 hover:shadow-primary/50 font-medium"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 10. 书签导入弹窗 -->
    <BookmarkImport
      :show="showBookmarkImport"
      :categories="uniqueCategories"
      :get-auth-headers="getWriteAuthHeaders"
      @close="showBookmarkImport = false"
      @refresh="refreshNavData"
    />

    <PasswordModal
      :show="showAdminAuthModal"
      v-model="adminAuthPassword"
      z-index="z-[60]"
      @close="cancelAdminAuth"
      @confirm="confirmAdminAuth"
    />

    <AddWebsiteModal
      :show="showAddWebsiteModal"
      :loading="addWebsiteLoading"
      :error="addWebsiteError"
      :categories="uniqueCategories"
      :is-admin-mode="isAdminBaseMode"
      :is-logged-in="isLoggedIn"
      :initialCategory="resolvedAddCategory"
      @close="showAddWebsiteModal = false"
      @submit="submitAddWebsite"
    />

    <!-- 密码与安全管理弹窗 -->
    <PasswordManagementModal
      :show="showPasswordManagementModal"
      :is-logged-in="isLoggedIn"
      :current-user="currentUser"
      :user-token="userToken"
      :initial-tab="passwordManagementInitialTab"
      @close="showPasswordManagementModal = false"
      @admin-password-changed="handleAdminPasswordChanged"
      @private-password-changed="handlePrivatePasswordChanged"
      @user-password-changed="handleUserPasswordChanged"
      @open-sync="showSyncModal = true"
    />
    <!-- 11. 移动到分类弹窗（移动端 & 批量移动共用） -->
    <div v-if="showMoveModal" class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4" @click.self="showMoveModal = false">
      <div class="fixed inset-0 bg-black/70 backdrop-blur-md pointer-events-none"></div>
      <div class="relative z-10 bg-white/95 dark:bg-gray-800/95 border border-gray-200 dark:border-white/10 rounded-2xl shadow-2xl p-5 w-full max-w-sm">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-base font-bold text-gray-900 dark:text-white">
            {{ moveTargetItem ? `移动「${moveTargetItem.name}」到分类` : `批量移动 ${selectedCardIds.size} 个网站` }}
          </h3>
          <button @click="showMoveModal = false" class="p-1 text-gray-400 hover:text-gray-700 dark:hover:text-white">✕</button>
        </div>
        <div class="max-h-64 overflow-y-auto space-y-1.5 custom-scrollbar">
          <button
            v-for="cat in uniqueCategories"
            :key="cat"
            @click="confirmMoveTarget(cat)"
            class="w-full px-3 py-2 rounded-xl text-left text-sm bg-gray-50 dark:bg-gray-900/50 hover:bg-primary hover:text-white text-gray-800 dark:text-gray-200 transition-colors flex items-center justify-between"
          >
            <span class="truncate">{{ cat }}</span>
            <span class="text-xs opacity-60">→</span>
          </button>
        </div>
      </div>
    </div>

    <!-- 12. 数据备份与恢复弹窗 -->
    <BackupRestoreModal
      :show="showBackupModal"
      :nav-items="navItems"
      :get-auth-headers="getWriteAuthHeaders"
      :preferences="exportPreferences()"
      @close="showBackupModal = false"
      @refresh="refreshNavData"
      @open-html-import="showBackupModal = false; showBookmarkImport = true"
      @apply-preferences="applyPreferences($event); scheduleSync()"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch, nextTick, reactive } from 'vue'
import draggable from 'vuedraggable'
// ✅ 引入搜索引擎和友情链接
import { fetchNavItems, fetchFriendLinks, searchEngines } from './data'
import NavCard from './components/NavCard.vue'
import ThemeModal from './components/ThemeModal.vue'
import ContextMenu from './components/ContextMenu.vue'
import BookmarkImport from './components/BookmarkImport.vue'
import { useTheme } from './composables/useTheme'
import TopBar from './components/TopBar.vue'
import SearchPanel from './components/SearchPanel.vue'
import PasswordModal from './components/modals/PasswordModal.vue'
import AddWebsiteModal from './components/modals/AddWebsiteModal.vue'
import PasswordManagementModal from './components/modals/PasswordManagementModal.vue'
import BackupRestoreModal from './components/modals/BackupRestoreModal.vue'
import { isTextIcon, parseTextIcon, buildTextIconString, formatTextIconLines } from './utils/icon'
import { buildCategoryTree, isSafeHttpUrl } from './utils/categories'

// 初始化主题与布局设置系统
const { settings: themeSettings, exportPreferences, applyPreferences } = useTheme()

// === 状态定义 ===
const navItems = ref([])  // 改为响应式数组
const activeCategory = ref('frequent')

const uniqueCategories = computed(() => {
  let cats = navItems.value.map(item => item.category)
  if (!isLoggedIn.value) {
    cats = cats.filter(c => c !== '我的服务' && c !== '私密')
  } else {
    if (!cats.includes('私密')) {
      cats.push('私密')
    }
  }
  return [...new Set(cats)]
})
const searchQuery = ref('')
const debouncedQuery = ref(searchQuery.value)
const SEARCH_DEBOUNCE_MS = 200
const showEngineList = ref(false)
const isNavSearchMode = ref(false)  // 是否处于导航搜索模式
const showFriendModal = ref(false) // 控制友链弹窗
const friendLinksList = ref([]) // 友情链接列表（响应式）
const showPasswordModal = ref(false) // 控制密码弹窗
const showSyncModal = ref(false) // 控制同步弹窗
const showThemeModal = ref(false) // 控制外观与布局设置中心弹窗
const themeModalInitialTab = ref('appearance')
const showBackupModal = ref(false) // 控制数据备份与恢复弹窗
const showMobileSidebar = ref(false) // 移动端侧边栏抽屉
const showEditModal = ref(false) // 控制编辑弹窗
const showBookmarkImport = ref(false) // 控制书签导入弹窗
const showAddWebsiteModal = ref(false) // 控制添加网站弹窗
const showPasswordManagementModal = ref(false) // 控制密码管理弹窗
const passwordManagementInitialTab = ref('account') // 密码管理当前激活标签

// 批量管理与快捷移动状态
const isBatchMode = ref(false)
const selectedCardIds = ref(new Set())
const showMoveModal = ref(false)
const moveTargetItem = ref(null)

// 跨分类拖拽与侧边栏折叠状态
const draggingCardItem = ref(null)
const dragOverCategoryTarget = ref('')
const expandedGroups = ref(new Set())

// 置顶到常用的 URL 列表
const pinnedUrls = ref([])

const openThemeModal = (tab = 'appearance') => {
  themeModalInitialTab.value = tab
  showThemeModal.value = true
}

const allSearchEngines = computed(() => {
  const custom = (themeSettings.value.customEngines || []).map(e => ({
    ...e,
    icon: e.icon || '/favicon.svg'
  }))
  return [...searchEngines, ...custom]
})

const resolvedAddCategory = computed(() => {
  const cur = activeCategory.value
  if (cur === 'frequent' || cur === 'favorites' || cur === 'nav-search') {
    return navItems.value.length > 0 ? navItems.value[0].category : ''
  }
  if (cur.startsWith('__group__:')) {
    const groupName = cur.slice('__group__:'.length)
    const node = categoryTree.value.find(g => g.group === groupName)
    return node?.categories?.[0]?.category || ''
  }
  return cur
})

const gridDensityClass = computed(() => {
  if (themeSettings.value.cardDensity === 'compact') {
    return 'grid-cols-4 md:grid-cols-8 xl:grid-cols-10 gap-1'
  }
  if (themeSettings.value.cardDensity === 'comfortable') {
    return 'grid-cols-3 md:grid-cols-5 xl:grid-cols-7 gap-2.5'
  }
  return 'grid-cols-4 md:grid-cols-7 xl:grid-cols-9 gap-1.5'
})

const openPasswordModalWithTab = (tab = null) => {
  const targetTab = tab || (isLoggedIn.value ? 'account' : 'admin')
  passwordManagementInitialTab.value = targetTab
  showPasswordManagementModal.value = true
}

const handleAdminPasswordChanged = (newPassword) => {
  cachedAdminPassword.value = newPassword
  adminPasswordExpiry.value = Date.now() + PASSWORD_CACHE_DURATION
  syncStatus.value = { type: 'success', message: '✅ 管理员密码已更新' }
  setTimeout(() => syncStatus.value = null, 3000)
}

const handlePrivatePasswordChanged = () => {
  isPrivateUnlocked.value = false
  syncStatus.value = { type: 'success', message: '✅ 隐私密码已更新' }
  setTimeout(() => syncStatus.value = null, 3000)
}

const handleUserPasswordChanged = ({ userId, username }) => {
  userToken.value = ''
  currentUser.value = { username, userId }
  localStorage.removeItem('userToken')
  localStorage.removeItem('syncAuthToken')
  localStorage.setItem('currentUser', JSON.stringify({ username, userId }))
  syncStatus.value = { type: 'success', message: '✅ 账号密码已更新' }
  setTimeout(() => syncStatus.value = null, 3000)
}

const addWebsiteForm = ref({
  name: '',
  url: '',
  desc: '',
  category: '',
  iconUrl: '',
  lanUrl: '',
  darkIcon: false,
  isPublic: true
})
const addWebsiteLoading = ref(false)
const addWebsiteError = ref('')
const passwordInput = ref('') // 密码输入
const passwordConfirmInput = ref('') // 确认密码输入
const passwordErrorMessage = ref('') // 密码错误信息
const isPrivateSetupMode = ref(false) // 是否为首次设置私密密码模式
let searchDebounceTimer = null

// === 管理员认证弹窗状态 ===
const showAdminAuthModal = ref(false)
const adminAuthPassword = ref('')
const showAdminPassword = ref(false)
const adminPasswordInputRef = ref(null)
let adminAuthResolve = null

// 管理员密码缓存
const cachedAdminPassword = ref(null)
const adminPasswordExpiry = ref(0)
const PASSWORD_CACHE_DURATION = 30 * 60 * 1000 // 30 分钟
const isAdminBaseMode = ref(false) // 站长底座模式（开启后即使登录个人账号，写操作也直接作用于全局公共底座）

// 清除密码缓存
const clearAdminPasswordCache = () => {
  cachedAdminPassword.value = null
  adminPasswordExpiry.value = 0
  isAdminBaseMode.value = false
}

// 切换站长底座模式
const toggleAdminBaseMode = async () => {
  if (isAdminBaseMode.value) {
    isAdminBaseMode.value = false
    syncStatus.value = { type: 'success', message: '已退出站长底座模式（恢复个人账号操作）' }
    setTimeout(() => syncStatus.value = null, 2500)
    return
  }

  const adminPassword = await requestAdminPassword()
  if (!adminPassword) return

  try {
    const response = await fetch('/api/auth/verify-admin', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: adminPassword })
    })
    const result = await response.json()

    if (response.ok && result.success) {
      isAdminBaseMode.value = true
      syncStatus.value = { type: 'success', message: '🛡️ 已开启站长底座模式（全局生效）' }
      setTimeout(() => syncStatus.value = null, 2500)
    } else {
      clearAdminPasswordCache()
      alert(result.error || '管理员密码验证失败')
    }
  } catch (error) {
    clearAdminPasswordCache()
    alert('验证管理员密码失败：' + error.message)
  }
}

// 获取写操作鉴权请求头（站长底座模式或访客写操作使用管理员密码 Bearer；已登录普通用户依赖 HttpOnly Cookie）
const getWriteAuthHeaders = async () => {
  if (isAdminBaseMode.value) {
    const adminPassword = await requestAdminPassword()
    if (!adminPassword) {
      isAdminBaseMode.value = false
      return null
    }
    return { Authorization: `Bearer ${adminPassword}` }
  }
  if (isLoggedIn.value) {
    return userToken.value ? { Authorization: `Bearer ${userToken.value}` } : {}
  }
  const adminPassword = await requestAdminPassword()
  if (!adminPassword) return null
  return { Authorization: `Bearer ${adminPassword}` }
}

// 请求管理员密码
const requestAdminPassword = () => {
  // 1. 检查是否有有效缓存
  if (cachedAdminPassword.value && Date.now() < adminPasswordExpiry.value) {
    return Promise.resolve(cachedAdminPassword.value)
  }

  // 2. 无缓存，显示弹窗
  return new Promise((resolve) => {
    adminAuthPassword.value = ''
    showAdminPassword.value = false
    showAdminAuthModal.value = true
    adminAuthResolve = resolve
    
    // 自动聚焦
    nextTick(() => {
      adminPasswordInputRef.value?.focus()
    })
  })
}

// 确认管理员认证
const confirmAdminAuth = () => {
  if (adminAuthResolve) {
    // 更新缓存
    cachedAdminPassword.value = adminAuthPassword.value
    adminPasswordExpiry.value = Date.now() + PASSWORD_CACHE_DURATION
    
    adminAuthResolve(adminAuthPassword.value)
    adminAuthResolve = null
  }
  showAdminAuthModal.value = false
}

// 取消管理员认证
const cancelAdminAuth = () => {
  if (adminAuthResolve) {
    adminAuthResolve(null) // 返回 null 表示取消
    adminAuthResolve = null
  }
  showAdminAuthModal.value = false
}

// 创建搜索输入引用
const searchInputRef = ref(null)

// 清除搜索函数
const clearSearch = () => {
  searchQuery.value = ''
  // 聚焦到搜索输入框
  nextTick(() => {
    if (searchInputRef.value) {
      searchInputRef.value.focus()
    }
  })
}
// === 右键菜单状态 ===
const contextMenuVisible = ref(false)
const contextMenuX = ref(0)
const contextMenuY = ref(0)
const contextMenuItem = ref(null)

// === 友情链接右键菜单状态 ===
const friendContextMenuVisible = ref(false)
const friendContextMenuX = ref(0)
const friendContextMenuY = ref(0)
const friendContextMenuItem = ref(null)

// === 编辑表单状态 ===
const editForm = ref({
  id: null,
  name: '',
  url: '',
  desc: '',
  iconUrl: '',
  lanUrl: '',
  darkIcon: false,
  isPublic: true,
  category: ''
})
const editIconType = ref('image') // 'image' | 'text'
const editTextIconForm = reactive({
  text: '',
  color: '#ffffff',
  bgColor: '#3b82f6',
  radius: 8
})

const editPreviewLines = computed(() => {
  return formatTextIconLines(editTextIconForm.text || '文字')
})

const editPreviewFontSizeClass = computed(() => {
  const text = editTextIconForm.text || ''
  if (text.length <= 2) {
    return 'text-base'
  } else if (text.length <= 4) {
    return 'text-xs sm:text-sm'
  } else {
    return 'text-[9px] sm:text-[10px] leading-[1.1]'
  }
})

const editColorPresets = [
  { name: '蓝色', bg: '#3b82f6', text: '#ffffff' },
  { name: '绿色', bg: '#10b981', text: '#ffffff' },
  { name: '紫色', bg: '#8b5cf6', text: '#ffffff' },
  { name: '玫瑰', bg: '#f43f5e', text: '#ffffff' },
  { name: '琥珀', bg: '#f59e0b', text: '#ffffff' },
  { name: '靛青', bg: '#6366f1', text: '#ffffff' },
  { name: '青色', bg: '#14b8a6', text: '#ffffff' },
  { name: '深灰', bg: '#374151', text: '#ffffff' },
  { name: '薄荷', bg: '#a7f3d0', text: '#065f46' },
  { name: '樱花', bg: '#fbcfe8', text: '#9d174d' }
]

const applyEditPreset = (preset) => {
  editTextIconForm.color = preset.text
  editTextIconForm.bgColor = preset.bg
}

// 自动推荐图标文字
watch(() => editForm.value?.name, (newName) => {
  if (newName && !editTextIconForm.text && showEditModal.value) {
    editTextIconForm.text = newName.slice(0, 2).toUpperCase()
  }
})

const passwordError = ref(false) // 密码错误提示
const isPrivateUnlocked = ref(false) // 私密分类是否已解锁
const currentEngine = ref(searchEngines[0])

// === 云同步状态 ===
const API_BASE = import.meta.env.VITE_SYNC_API || '' // 使用相对路径，指向 Pages Functions
const syncAuthToken = ref(localStorage.getItem('syncAuthToken') || generateDeviceId())
const isSyncing = ref(false)
const syncStatus = ref(null)
const isAutoFilling = ref(false)

// 自动匹配图标
const autoFillIcons = async () => {
  if (isAutoFilling.value) return
  const authHeaders = await getWriteAuthHeaders()
  if (!authHeaders) return
  if (!confirm('将为所有缺少图标的网站自动匹配图标，是否继续？')) return
  isAutoFilling.value = true
  try {
    const response = await fetch(`${API_BASE}/api/websites/autofill-icons`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      }
    })
    const result = await response.json()
    if (result.success) {
      syncStatus.value = { type: 'success', message: result.message }
      await refreshNavData()
    } else {
      syncStatus.value = { type: 'error', message: result.error || result.message }
    }
    setTimeout(() => { syncStatus.value = null }, 3000)
  } catch (error) {
    syncStatus.value = { type: 'error', message: '匹配图标失败: ' + error.message }
  } finally {
    isAutoFilling.value = false
  }
}
const SYNC_DEBOUNCE_MS = 1200
let syncTimer = null
let syncDirty = false
let syncPending = false

// === 用户登录状态 ===
const isLoggedIn = ref(!!localStorage.getItem('currentUser') || !!localStorage.getItem('userToken'))  // 是否已登录（挂载后会通过 /api/auth/me 校验 Cookie）
const currentUser = ref(JSON.parse(localStorage.getItem('currentUser') || 'null'))  // 当前用户信息
const userToken = ref(localStorage.getItem('userToken') || '')  // 仅保留内存或历史迁移，不再持久化到 localStorage

// 登录表单状态
const loginUsername = ref('')
const loginPassword = ref('')
const registerUsername = ref('')
const registerPassword = ref('')
const authMode = ref('login')  // 'login' 或 'register'
const authError = ref('')
const authLoading = ref(false)

// === 拖拽模式控制 ===
const isDragModeActive = ref(false) // 拖拽模式是否激活

// === 分类编辑模式 ===
const isCategoryEditModeActive = ref(false) // 分类编辑模式是否激活
const categoryOrder = ref([]) // 分类自定义顺序
const draggingCategoryIndex = ref(-1) // 正在拖拽的分类索引
const draggedCategoryName = ref('') // 正在拖拽的分类名称
const tempCategoryOrder = ref([]) // 拖拽过程中的临时顺序

const fileInput = ref(null)
const isUploading = ref(false)

// 处理文件上传
const handleFileUpload = async (event) => {
  const file = event.target.files[0]
  if (!file) return

  // 验证管理员密码（因为上传接口需要鉴权）
  const adminPassword = await requestAdminPassword()
  if (!adminPassword) {
    // 清空文件选择，以便下次能重新选择同一个文件
    event.target.value = ''
    return
  }

  isUploading.value = true

  try {
    const formData = new FormData()
    formData.append('file', file)

    const response = await fetch('/api/upload/image', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Authorization': `Bearer ${adminPassword}`
      },
      body: formData
    })

    const result = await response.json()

    if (response.ok && result.success) {
      // 上传成功，自动填入 URL
      editForm.value.iconUrl = result.url
      alert('上传成功！')
    } else {
      if (response.status === 401) clearAdminPasswordCache()
      alert('上传失败：' + (result.error || result.message))
    }
  } catch (error) {
    console.error('上传出错:', error)
    alert('上传出错：' + error.message)
  } finally {
    isUploading.value = false
    // 清空文件选择
    event.target.value = ''
  }
}

// 切换分类编辑模式
const toggleCategoryEditMode = () => {
  closeTopSubmenu()
  isCategoryEditModeActive.value = !isCategoryEditModeActive.value
  if (!isCategoryEditModeActive.value) {
    // 退出编辑模式时保存顺序
    saveCategoryOrder()
    // 自动触发云同步（从 localStorage 读取最新值）
    scheduleSync()
  }
}

// 处理分类按钮点击
const handleCategoryClick = async (item) => {
  if (isCategoryEditModeActive.value) {
    // 编辑模式下不切换分类
    return
  }

  if (item.category === '私密') {
    if (isPrivateUnlocked.value) {
      activeCategory.value = '私密'
      return
    }

    passwordInput.value = ''
    passwordConfirmInput.value = ''
    passwordError.value = false
    passwordErrorMessage.value = ''

    // 查询当前用户是否已设置过个人私密密码
    if (isLoggedIn.value) {
      try {
        const headers = userToken.value ? { 'Authorization': `Bearer ${userToken.value}` } : {}
        const res = await fetch('/api/private/status', {
          credentials: 'same-origin',
          headers
        })
        const data = await res.json()
        if (data.isLoggedIn && !data.hasPassword) {
          isPrivateSetupMode.value = true
        } else {
          isPrivateSetupMode.value = false
        }
      } catch (e) {
        isPrivateSetupMode.value = false
      }
    } else {
      isPrivateSetupMode.value = false
    }

    showPasswordModal.value = true
  } else {
    activeCategory.value = item.category
  }
}

// 重命名分类
const editCategory = async (oldName) => {
  const newName = prompt(`请输入「${oldName}」的新名称：`, oldName)

  if (!newName || newName === oldName) {
    return
  }

  const authHeaders = await getWriteAuthHeaders()
  if (!authHeaders) return

  try {
    const response = await fetch('/api/categories/rename', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify({ oldName, newName })
    })

    const result = await response.json()

    if (response.ok && result.success) {
      alert(result.message)
      // 重新加载数据（局部刷新，保留密码缓存）
      await refreshNavData()
    } else {
      if (response.status === 401) clearAdminPasswordCache()
      alert('重命名失败：' + (result.error || result.message))
    }
  } catch (error) {
    alert('重命名失败：' + error.message)
  }
}

// 删除分类
const deleteCategory = async (categoryName) => {
  const confirmMsg = isAdminBaseMode.value
    ? `【站长底座模式】确定要从全局公共底座中彻底删除分类「${categoryName}」吗？\n\n注意：这将删除该分类下的所有公共网站，所有用户都将受影响！`
    : `确定要删除分类「${categoryName}」吗？\n\n注意：这将删除该分类下的所有网站！`
  const confirmed = confirm(confirmMsg)

  if (!confirmed) {
    return
  }

  const authHeaders = await getWriteAuthHeaders()
  if (!authHeaders) return

  try {
    const response = await fetch('/api/categories/delete', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify({ name: categoryName })
    })

    const result = await response.json()

    if (response.ok && result.success) {
      alert(result.message)
      // 重新加载数据（局部刷新，保留密码缓存）
      await refreshNavData()
    } else {
      if (response.status === 401) clearAdminPasswordCache()
      alert('删除失败：' + (result.error || result.message))
    }
  } catch (error) {
    alert('删除失败：' + error.message)
  }
}

// 新建分类（支持 "一级分组/二级子分类" 与管理员设为私密分类）
const createNewCategory = async () => {
  const name = prompt('请输入新分类的名称（支持用“分组/子分类”创建两级分类，例如：开发/工具）：')

  if (!name || !name.trim()) {
    return
  }

  let isPublic = true
  if (isAdminBaseMode.value && name.trim() !== '私密' && name.trim() !== '我的服务') {
    const makePrivate = confirm('是否将该分类设为「仅登录可见」（私密分类）？\n\n点击“确定”设为私密分类；点击“取消”设为全站公开分类。')
    isPublic = !makePrivate
  }

  const authHeaders = await getWriteAuthHeaders()
  if (!authHeaders) return

  try {
    const response = await fetch('/api/categories/create', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify({ name: name.trim(), isPublic })
    })

    const result = await response.json()

    if (response.ok && result.success) {
      alert(result.message)
      // 重新加载数据（局部刷新，保留密码缓存）
      await refreshNavData()
    } else {
      if (response.status === 401) clearAdminPasswordCache()
      alert('创建失败：' + (result.error || result.message))
    }
  } catch (error) {
    alert('创建失败：' + error.message)
  }
}

// 保存分类顺序
const saveCategoryOrder = () => {
  // 优先使用 tempCategoryOrder（确保获取最新的拖拽顺序）
  const orderToSave = tempCategoryOrder.value.length > 0
    ? tempCategoryOrder.value
    : categoryOrder.value

  console.log('保存分类顺序到 localStorage:', orderToSave)

  // 保存到 localStorage
  localStorage.setItem('navCategoryOrder', JSON.stringify(orderToSave))
}

// 按照自定义顺序排序分类
const sortedNavItems = computed(() => {
  // 如果正在拖拽，使用临时顺序
  const order = (isCategoryEditModeActive.value && tempCategoryOrder.value.length > 0)
    ? tempCategoryOrder.value
    : categoryOrder.value

  // 过滤掉友情链接分类（友情链接仅在底部显示，不在主分类栏）
  let items = navItems.value.filter(item => item.category !== '友情链接')
  
  if (!isLoggedIn.value) {
    items = items.filter(item => item.category !== '我的服务' && item.category !== '私密')
  } else {
    // 保证已登录用户的私密选项卡始终存在（新注册用户为空白，可自己创建）
    if (!items.some(item => item.category === '私密')) {
      items.push({
        category: '私密',
        items: []
      })
    }
  }

  if (order.length === 0) {
    return items
  }

  // 创建排序后的数组
  const sorted = []
  const ordered = new Set(order)
  const remaining = []

  // 先按照自定义顺序排列
  order.forEach(cat => {
    const found = items.find(item => item.category === cat)
    if (found) sorted.push(found)
  })

  // 然后添加未排序的分类
  items.forEach(item => {
    if (!ordered.has(item.category)) {
      remaining.push(item)
    }
  })

  return [...sorted, ...remaining]
})

// 分类拖拽开始
const onCategoryDragStart = (event, index) => {
  console.log('拖拽开始:', index, sortedNavItems.value[index]?.category)
  draggingCategoryIndex.value = index
  draggedCategoryName.value = sortedNavItems.value[index].category

  // 创建临时顺序的副本
  tempCategoryOrder.value = sortedNavItems.value.map(item => item.category)

  // 设置拖拽数据
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', index.toString())

  // 添加拖拽视觉反馈
  setTimeout(() => {
    if (event.target) {
      event.target.style.opacity = '0.4'
      event.target.style.transform = 'scale(0.95)'
    }
  }, 0)

  console.log('临时顺序:', tempCategoryOrder.value)
}

// 分类拖拽结束
const onCategoryDragEnd = (event) => {
  console.log('拖拽结束，应用顺序:', tempCategoryOrder.value)

  // 恢复样式
  if (event.target) {
    event.target.style.opacity = ''
    event.target.style.transform = ''
  }

  if (draggingCategoryIndex.value !== -1 && tempCategoryOrder.value.length > 0) {
    // 应用临时顺序
    categoryOrder.value = [...tempCategoryOrder.value]
    console.log('最终保存顺序:', categoryOrder.value)
  }

  draggingCategoryIndex.value = -1
  draggedCategoryName.value = ''
  tempCategoryOrder.value = []
}

// 分类拖拽经过（阻止默认行为以允许 drop）
const onCategoryDragOver = (event) => {
  event.preventDefault()
  event.dataTransfer.dropEffect = 'move'
}

// 分类拖拽进入（用于视觉反馈）
const onCategoryDragEnter = (event, index) => {
  if (draggingCategoryIndex.value === -1 || draggingCategoryIndex.value === index) {
    return
  }

  // 添加目标位置的视觉反馈
  event.target.style.transform = 'scale(1.05)'
  event.target.style.boxShadow = '0 0 0 2px rgba(168, 85, 247, 0.5)'
  console.log('拖拽进入目标:', index, '可以将', sortedNavItems.value[draggingCategoryIndex.value]?.category, '移动到', sortedNavItems.value[index]?.category)
}

// 分类拖拽离开
const onCategoryDragLeave = (event) => {
  // 清除视觉反馈
  if (event.target && draggingCategoryIndex.value !== sortedNavItems.value.findIndex(item => item.category === event.target.textContent?.trim())) {
    event.target.style.transform = ''
    event.target.style.boxShadow = ''
  }
}

// 分类放下
const onCategoryDrop = (event, targetIndex) => {
  event.preventDefault()
  event.stopPropagation()

  // 清除目标位置的视觉反馈
  if (event.target) {
    event.target.style.transform = ''
    event.target.style.boxShadow = ''
  }

  console.log('放下到位置:', targetIndex, '从位置:', draggingCategoryIndex.value)

  const fromIndex = draggingCategoryIndex.value
  if (fromIndex === -1 || fromIndex === targetIndex) {
    console.log('无效的拖拽操作')
    return
  }

  // 获取当前临时顺序
  const items = [...tempCategoryOrder.value]
  console.log('当前临时顺序:', items)

  // 移除被拖拽的元素
  const draggedItem = items[fromIndex]
  items.splice(fromIndex, 1)

  // 插入到新位置（全局拖拽 - 可以跨越任意距离）
  items.splice(targetIndex, 0, draggedItem)

  // 更新临时顺序
  tempCategoryOrder.value = items
  draggingCategoryIndex.value = targetIndex

  console.log('更新后的临时顺序:', tempCategoryOrder.value)
  console.log(`✓ 已将「${draggedItem}」从位置 ${fromIndex} 移动到位置 ${targetIndex}`)
}

// 两级分类树结构与顶部单行横向滚动导航状态
const categoryTree = computed(() => buildCategoryTree(sortedNavItems.value))
const openTopSubmenuGroup = ref('')
const topSubmenuLeft = ref(0)
const topNavShellRef = ref(null)
const topNavTrackRef = ref(null)
const canScrollNavLeft = ref(false)
const canScrollNavRight = ref(false)

const openTopSubmenuNode = computed(() => {
  if (!openTopSubmenuGroup.value) return null
  return categoryTree.value.find(g => g.group === openTopSubmenuGroup.value) || null
})

const closeTopSubmenu = () => {
  openTopSubmenuGroup.value = ''
}

const updateTopNavScrollState = () => {
  const track = topNavTrackRef.value
  if (!track || isCategoryEditModeActive.value) {
    canScrollNavLeft.value = false
    canScrollNavRight.value = false
    return
  }
  canScrollNavLeft.value = track.scrollLeft > 2
  canScrollNavRight.value = track.scrollLeft + track.clientWidth < track.scrollWidth - 2
}

const scrollTopNav = (direction) => {
  const track = topNavTrackRef.value
  if (!track) return
  closeTopSubmenu()
  const step = Math.max(180, Math.round(track.clientWidth * 0.6))
  track.scrollBy({ left: direction * step, behavior: 'smooth' })
}

const handleTopNavTrackScroll = () => {
  updateTopNavScrollState()
  if (openTopSubmenuGroup.value) {
    closeTopSubmenu()
  }
}

const handleTopNavWheel = (event) => {
  if (isCategoryEditModeActive.value) return
  const track = topNavTrackRef.value
  if (!track || track.scrollWidth <= track.clientWidth + 2) return
  if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
    event.preventDefault()
    track.scrollLeft += event.deltaY
    if (openTopSubmenuGroup.value) {
      closeTopSubmenu()
    }
  }
}

const toggleTopSubmenu = (groupNode, event) => {
  if (openTopSubmenuGroup.value === groupNode.group) {
    closeTopSubmenu()
    return
  }
  const groupEl = event?.currentTarget?.closest?.('.top-nav-group')
  const shellEl = topNavShellRef.value
  if (groupEl && shellEl) {
    const groupRect = groupEl.getBoundingClientRect()
    const shellRect = shellEl.getBoundingClientRect()
    const rawLeft = groupRect.left - shellRect.left
    const maxLeft = Math.max(4, shellRect.width - 140)
    topSubmenuLeft.value = Math.max(4, Math.min(rawLeft, maxLeft))
  } else {
    topSubmenuLeft.value = 4
  }
  openTopSubmenuGroup.value = groupNode.group
}

watch([categoryTree, isCategoryEditModeActive], () => {
  nextTick(updateTopNavScrollState)
})

const handleTopNavOutsideClick = (event) => {
  if (!openTopSubmenuGroup.value) return
  if (event?.target?.closest?.('.top-nav-submenu, .top-nav-toggle')) return
  closeTopSubmenu()
}

const handleTopNavKeydown = (event) => {
  if (event.key === 'Escape' && openTopSubmenuGroup.value) {
    closeTopSubmenu()
  }
}

const getVisibleAllowedCategories = () => {
  return isLoggedIn.value
    ? navItems.value
    : navItems.value.filter(c => c.category !== '我的服务' && c.category !== '私密')
}

const frequentCount = computed(() => {
  const seenUrls = new Set()
  const blacklist = customOrder.value._frequentBlacklist || []
  let total = 0
  for (const cat of getVisibleAllowedCategories()) {
    for (const item of cat.items || []) {
      if (!seenUrls.has(item.url)) {
        seenUrls.add(item.url)
        if (!blacklist.includes(item.url)) {
          total++
        }
      }
    }
  }
  const limit = Number(themeSettings.value.frequentLimit) || 16
  return Math.min(total, limit)
})

const favoritesCount = computed(() => {
  let count = 0
  for (const cat of getVisibleAllowedCategories()) {
    for (const item of cat.items || []) {
      if (isFavorite(item)) count++
    }
  }
  return count
})

const getGroupBadgeCount = (groupNode) => {
  if (groupNode.rootCategory && groupNode.rootCategory.items.length > 0) {
    return groupNode.rootCategory.items.length
  }
  return groupNode.totalCount
}

const getGroupDropTarget = (groupNode) => {
  return groupNode.rootCategory ? groupNode.rootCategory.category : groupNode.categories[0].category
}

const selectTopCategory = (cat) => {
  closeTopSubmenu()
  activeCategory.value = cat
}

const isGroupActive = (groupNode) => {
  if (activeCategory.value === `__group__:${groupNode.group}`) return true
  return groupNode.categories.some(c => c.category === activeCategory.value)
}

const handleGroupClick = (groupNode) => {
  closeTopSubmenu()
  if (!groupNode.hasChildren) {
    handleCategoryClick(groupNode.categories[0])
  } else if (groupNode.rootCategory && (groupNode.rootCategory.items.length > 0 || groupNode.rootCategory.category === '私密')) {
    handleCategoryClick(groupNode.rootCategory)
  } else {
    activeCategory.value = `__group__:${groupNode.group}`
  }
}

const handleSubCategoryClick = (subCat) => {
  closeTopSubmenu()
  handleCategoryClick(subCat)
}

const toggleSidebarGroup = (groupNode) => {
  const next = new Set(expandedGroups.value)
  if (next.has(groupNode.group)) {
    next.delete(groupNode.group)
  } else {
    next.add(groupNode.group)
  }
  expandedGroups.value = next
  if (groupNode.rootCategory && (groupNode.rootCategory.items.length > 0 || groupNode.rootCategory.category === '私密')) {
    handleCategoryClick(groupNode.rootCategory)
  } else {
    activeCategory.value = `__group__:${groupNode.group}`
  }
}

// 跨分类拖拽卡片辅助
const onCardNativeDragStart = (item) => {
  if (!isDragModeActive.value) return
  draggingCardItem.value = item
}

const onCardNativeDragEnd = () => {
  draggingCardItem.value = null
  dragOverCategoryTarget.value = ''
}

const onCategoryDropTargetOver = (event, targetCategory) => {
  if (!draggingCardItem.value) return
  event.dataTransfer.dropEffect = 'move'
  dragOverCategoryTarget.value = targetCategory
}

const onCardDropToCategory = async (event, targetCategory) => {
  event.preventDefault()
  dragOverCategoryTarget.value = ''
  const card = draggingCardItem.value
  draggingCardItem.value = null
  if (!card || !targetCategory) return
  const currentCat = navItems.value.find(c => c.items.some(i => i.id === card.id))?.category
  if (currentCat === targetCategory) return
  await moveWebsiteToCategory(card, targetCategory)
}

// 静默获取写鉴权头（用于退出拖拽时自动同步排序，不弹出未预期密码框）
const getSilentWriteAuthHeaders = () => {
  if (isAdminBaseMode.value && cachedAdminPassword.value && Date.now() < adminPasswordExpiry.value) {
    return { Authorization: `Bearer ${cachedAdminPassword.value}` }
  }
  if (isLoggedIn.value) {
    return userToken.value ? { Authorization: `Bearer ${userToken.value}` } : {}
  }
  if (cachedAdminPassword.value && Date.now() < adminPasswordExpiry.value) {
    return { Authorization: `Bearer ${cachedAdminPassword.value}` }
  }
  return null
}

const persistReorderToServer = async () => {
  if (!enableDrag.value) return
  const authHeaders = getSilentWriteAuthHeaders()
  if (!authHeaders) return
  const orderedIds = draggablesList.value.map(i => i.id).filter(id => Number.isInteger(Number(id)) && Number(id) > 0)
  if (orderedIds.length === 0) return
  try {
    await fetch('/api/websites/reorder', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify({ orderedIds })
    })
  } catch (e) {
    console.warn('保存排序到服务端失败:', e)
  }
}

// 切换拖拽模式
const toggleDragMode = async () => {
  isDragModeActive.value = !isDragModeActive.value
  if (!isDragModeActive.value) {
    await persistReorderToServer()
    // 完成拖拽，立即同步到云端（跳过 debounce）
    syncToCloud()
    // 显示保存提示
    syncStatus.value = { type: 'success', message: '✅ 拖拽排序已保存' }
    setTimeout(() => syncStatus.value = null, 3000)
  }
}

// === 批量管理逻辑 ===
const toggleBatchMode = () => {
  isBatchMode.value = !isBatchMode.value
  selectedCardIds.value = new Set()
  if (isBatchMode.value && isDragModeActive.value) {
    isDragModeActive.value = false
  }
}

const toggleCardSelection = (item) => {
  if (!item || !item.id) return
  const next = new Set(selectedCardIds.value)
  if (next.has(item.id)) {
    next.delete(item.id)
  } else {
    next.add(item.id)
  }
  selectedCardIds.value = next
}

const selectAllCurrentCards = () => {
  const next = new Set(selectedCardIds.value)
  for (const item of draggablesList.value) {
    if (item && item.id) next.add(item.id)
  }
  selectedCardIds.value = next
}

const openSingleMoveModal = (item) => {
  moveTargetItem.value = item
  showMoveModal.value = true
}

const openBatchMoveModal = () => {
  if (selectedCardIds.value.size === 0) return
  moveTargetItem.value = null
  showMoveModal.value = true
}

const confirmMoveTarget = async (targetCategory) => {
  showMoveModal.value = false
  if (moveTargetItem.value) {
    const item = moveTargetItem.value
    moveTargetItem.value = null
    await moveWebsiteToCategory(item, targetCategory)
    return
  }
  await executeBatchAction('move', { targetCategory })
}

const executeBatchAction = async (action, extra = {}) => {
  const ids = [...selectedCardIds.value]
  if (ids.length === 0) return
  const authHeaders = await getWriteAuthHeaders()
  if (!authHeaders) return

  try {
    const response = await fetch('/api/websites/batch-action', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify({ action, ids, ...extra })
    })
    const result = await response.json()
    if (response.ok && result.success) {
      syncStatus.value = { type: 'success', message: `✅ ${result.message || '批量操作成功'}` }
      setTimeout(() => syncStatus.value = null, 2500)
      selectedCardIds.value = new Set()
      await refreshNavData()
    } else {
      if (response.status === 401) clearAdminPasswordCache()
      alert('批量操作失败：' + (result.error || result.message))
    }
  } catch (e) {
    alert('批量操作失败：' + e.message)
  }
}

const executeBatchVisibility = async (isPublic) => {
  await executeBatchAction('set_visibility', { isPublic })
}

const executeBatchDelete = async () => {
  const count = selectedCardIds.value.size
  if (count === 0) return
  const confirmed = confirm(
    isAdminBaseMode.value
      ? `【站长底座模式】确定要从全局底座彻底删除选中的 ${count} 个网站吗？`
      : `确定要删除或从个人主页移除选中的 ${count} 个网站吗？`
  )
  if (!confirmed) return
  await executeBatchAction('delete')
}

// 生成设备 ID
function generateDeviceId() {
  return 'device_' + Math.random().toString(36).substring(2, 15)
}

// === 用户登录相关函数 ===

// 用户注册
const handleRegister = async () => {
  authError.value = ''
  authLoading.value = true

  try {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: registerUsername.value,
        password: registerPassword.value
      })
    })

    const result = await response.json()

    if (response.ok && result.success) {
      // 注册成功，自动登录
      loginUsername.value = registerUsername.value
      loginPassword.value = registerPassword.value
      await handleLogin()
    } else {
      authError.value = result.error || '注册失败'
    }
  } catch (error) {
    authError.value = '网络错误：' + error.message
  } finally {
    authLoading.value = false
  }
}

// 用户登录
const handleLogin = async () => {
  authError.value = ''
  authLoading.value = true

  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: loginUsername.value,
        password: loginPassword.value
      })
    })

    const result = await response.json()

    if (response.ok && result.success) {
      // 登录成功，会话由 HttpOnly Cookie 维护，不再将敏感 Token 写入 localStorage
      userToken.value = ''
      currentUser.value = { username: result.username, userId: result.userId }
      isLoggedIn.value = true

      localStorage.removeItem('userToken')
      localStorage.removeItem('syncAuthToken')
      localStorage.setItem('currentUser', JSON.stringify({ username: result.username, userId: result.userId }))

      // 登录成功后打开云同步弹窗，让用户选择上传或下载
      syncStatus.value = { type: 'info', message: `👋 欢迎回来，${result.username}！请选择同步方式` }
      setTimeout(() => syncStatus.value = null, 3000)

      // 自动打开云同步模态框
      showSyncModal.value = true

      // 刷新数据展示私有+个性化内容
      await refreshNavData()
    } else {
      authError.value = result.error || '登录失败'
    }
  } catch (error) {
    authError.value = '网络错误：' + error.message
  } finally {
    authLoading.value = false
  }
}

// 用户退出登录（调用服务端撤销会话并清除 HttpOnly Cookie）
const handleLogout = async () => {
  try {
    const headers = userToken.value ? { 'Authorization': `Bearer ${userToken.value}` } : {}
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers
    })
  } catch (e) {
    console.warn('调用登出接口失败:', e)
  }

  isLoggedIn.value = false
  currentUser.value = null
  userToken.value = ''
  syncAuthToken.value = generateDeviceId()

  localStorage.removeItem('userToken')
  localStorage.removeItem('currentUser')
  localStorage.removeItem('syncAuthToken')

  // 退出登录时，重置私密分类解锁状态、站长底座模式和当前选中分类
  isPrivateUnlocked.value = false
  isAdminBaseMode.value = false
  if (activeCategory.value === '我的服务' || activeCategory.value === '私密') {
    activeCategory.value = 'frequent'
  }

  syncStatus.value = { type: 'success', message: '✅ 已退出登录' }
  setTimeout(() => syncStatus.value = null, 2000)

  // 刷新数据回退为访客公共底座展示
  refreshNavData()
}

// === 点击统计 ===
const DATA_VERSION = '1.0' // 数据版本号
const clickCounts = ref({})
const favorites = ref(new Set())
const visitHistory = ref({})
const customOrder = ref({}) // 自定义排序 {category: [id1, id2, ...]}

// 从 localStorage 加载数据
onMounted(async () => {
  // 游客状态下，重置私密分类解锁状态和当前选中分类
  if (!isLoggedIn.value) {
    isPrivateUnlocked.value = false
    if (activeCategory.value === '我的服务' || activeCategory.value === '私密') {
      activeCategory.value = 'frequent'
    }
  }

  // 检查并清除旧格式的 token（避免同步失败）
  const oldUserToken = localStorage.getItem('userToken')
  const oldSyncToken = localStorage.getItem('syncAuthToken')

  // 旧格式 token 包含多个下划线（例如：user_1_1234567890_abc123）
  // 新格式 token 只有单个下划线（例如：user_1）
  const isOldTokenFormat = (token) => token && token.split('_').length > 2

  if (isOldTokenFormat(oldUserToken) || isOldTokenFormat(oldSyncToken)) {
    console.log('🔄 检测到旧格式 token，正在清除...')
    localStorage.removeItem('userToken')
    localStorage.removeItem('syncAuthToken')
    localStorage.removeItem('currentUser')
    userToken.value = ''
    syncAuthToken.value = ''
    currentUser.value = null
    isLoggedIn.value = false
    console.log('✓ 旧 token 已清除，请重新登录')
  }

  // 向服务端校验 HttpOnly Cookie（或遗留 token）的真实会话态
  try {
    const meHeaders = userToken.value ? { 'Authorization': `Bearer ${userToken.value}` } : {}
    const meRes = await fetch('/api/auth/me', {
      credentials: 'same-origin',
      headers: meHeaders
    })
    if (meRes.ok) {
      const meData = await meRes.json()
      if (meData.authenticated) {
        isLoggedIn.value = true
        currentUser.value = { username: meData.username, userId: meData.userId }
        localStorage.setItem('currentUser', JSON.stringify(currentUser.value))
      } else {
        isLoggedIn.value = false
        currentUser.value = null
        userToken.value = ''
        localStorage.removeItem('userToken')
        localStorage.removeItem('currentUser')
        localStorage.removeItem('syncAuthToken')
      }
    }
  } catch (e) {
    console.warn('校验登录态失败:', e)
  }

  // 加载导航网站数据（从 D1 数据库）
  try {
    navItems.value = await fetchNavItems()
    console.log('✓ 导航数据加载完成')
  } catch (error) {
    console.error('✗ 导航数据加载失败:', error)
  }

  // 加载友情链接数据
  try {
    friendLinksList.value = await fetchFriendLinks()
    console.log('✓ 友情链接加载完成:', friendLinksList.value.length, '个')
  } catch (error) {
    console.error('✗ 友情链接加载失败:', error)
  }

  // 监听网页可见性变化（从其他标签页切回来时自动刷新数据）
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible') {
      console.log('🔄 页面重新可见，自动刷新数据...')
      await refreshNavData()
    }
  })

  const savedVersion = localStorage.getItem('navDataVersion')
  const saved = localStorage.getItem('navClickCounts')
  const savedFavorites = localStorage.getItem('navFavorites')
  const savedVisits = localStorage.getItem('navVisits')
  const savedOrder = localStorage.getItem('navCustomOrder')
  const savedCategoryOrder = localStorage.getItem('navCategoryOrder')

  // 如果版本不匹配，清理旧数据
  if (savedVersion !== DATA_VERSION) {
    console.log('数据版本已更新，清理旧缓存数据')
    localStorage.removeItem('navClickCounts')
    localStorage.removeItem('navFavorites')
    localStorage.removeItem('navVisits')
    localStorage.removeItem('navCustomOrder')
    localStorage.removeItem('navCategoryOrder')
    localStorage.setItem('navDataVersion', DATA_VERSION)
    clickCounts.value = {}
    favorites.value = new Set()
    visitHistory.value = {}
    customOrder.value = {}
    categoryOrder.value = []
  } else {
    // 加载点击统计
    if (saved) {
      try {
        clickCounts.value = JSON.parse(saved)
      } catch (e) {
        console.error('Failed to parse click counts:', e)
        clickCounts.value = {}
      }
    }

    // 加载收藏列表
    if (savedFavorites) {
      try {
        const favArray = JSON.parse(savedFavorites)
        favorites.value = new Set(favArray)
      } catch (e) {
        console.error('Failed to parse favorites:', e)
        favorites.value = new Set()
      }
    }

    // 加载访问历史
    if (savedVisits) {
      try {
        visitHistory.value = JSON.parse(savedVisits)
      } catch (e) {
        console.error('Failed to parse visit history:', e)
        visitHistory.value = {}
      }
    }

    // 加载自定义排序
    if (savedOrder) {
      try {
        customOrder.value = JSON.parse(savedOrder)
      } catch (e) {
        console.error('Failed to parse custom order:', e)
        customOrder.value = {}
      }
    }

    // 加载分类顺序
    if (savedCategoryOrder) {
      try {
        categoryOrder.value = JSON.parse(savedCategoryOrder)
      } catch (e) {
        console.error('Failed to parse category order:', e)
        categoryOrder.value = []
      }
    }

    // 加载置顶常用网址
    const savedPinned = localStorage.getItem('navPinnedUrls')
    if (savedPinned) {
      try {
        pinnedUrls.value = JSON.parse(savedPinned)
      } catch {
        pinnedUrls.value = []
      }
    }
  }

  document.addEventListener('click', handleTopNavOutsideClick)
  document.addEventListener('keydown', handleTopNavKeydown)
  window.addEventListener('resize', updateTopNavScrollState)
  nextTick(updateTopNavScrollState)
})

onUnmounted(() => {
  document.removeEventListener('click', handleTopNavOutsideClick)
  document.removeEventListener('keydown', handleTopNavKeydown)
  window.removeEventListener('resize', updateTopNavScrollState)
})

// 记录点击
const recordClick = (item) => {
  const key = item.url
  clickCounts.value[key] = (clickCounts.value[key] || 0) + 1
  localStorage.setItem('navClickCounts', JSON.stringify(clickCounts.value))
}

// 记录访问时间
const recordVisit = (item) => {
  const key = item.url
  visitHistory.value[key] = new Date().toISOString()
  localStorage.setItem('navVisits', JSON.stringify(visitHistory.value))
}

// 获取最后访问时间
const lastVisitTime = (url) => {
  return visitHistory.value[url] || null
}

// 判断是否收藏
const isFavorite = (item) => {
  return favorites.value.has(item.url || item.id)
}

// 判断是否置顶到常用
const isPinned = (item) => {
  return pinnedUrls.value.includes(item?.url)
}

// 切换置顶状态
const togglePin = (item) => {
  if (!item?.url) return
  const next = [...pinnedUrls.value]
  const idx = next.indexOf(item.url)
  if (idx >= 0) {
    next.splice(idx, 1)
  } else {
    next.unshift(item.url)
  }
  pinnedUrls.value = next
  localStorage.setItem('navPinnedUrls', JSON.stringify(next))
  scheduleSync()
}

// 切换收藏状态
const toggleFavorite = (item) => {
  const key = item.url || item.id
  if (favorites.value.has(key)) {
    favorites.value.delete(key)
  } else {
    favorites.value.add(key)
  }
  // 保存到 localStorage
  localStorage.setItem('navFavorites', JSON.stringify([...favorites.value]))
  // 自动云同步
  scheduleSync()
}

// === 密码验证与设置逻辑 ===
const verifyPassword = async () => {
  passwordError.value = false
  passwordErrorMessage.value = ''

  if (isPrivateSetupMode.value) {
    // 首次设置私密空间密码
    if (!passwordInput.value || passwordInput.value.trim().length < 4) {
      passwordError.value = true
      passwordErrorMessage.value = '私密空间密码至少需要 4 个字符'
      return
    }
    if (passwordInput.value !== passwordConfirmInput.value) {
      passwordError.value = true
      passwordErrorMessage.value = '两次输入的密码不一致'
      return
    }

    try {
      const headers = { 'Content-Type': 'application/json' }
      if (userToken.value) {
        headers['Authorization'] = `Bearer ${userToken.value}`
      }
      const response = await fetch('/api/private/set-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ password: passwordInput.value.trim() })
      })

      const result = await response.json()

      if (response.ok && result.success) {
        isPrivateUnlocked.value = true
        showPasswordModal.value = false
        activeCategory.value = '私密'
        passwordInput.value = ''
        passwordConfirmInput.value = ''
        syncStatus.value = { type: 'success', message: '✅ 个人专属私密密码已设置并解锁！' }
        setTimeout(() => syncStatus.value = null, 3000)
      } else {
        passwordError.value = true
        passwordErrorMessage.value = result.error || '设置密码失败，请重试'
      }
    } catch (e) {
      passwordError.value = true
      passwordErrorMessage.value = '请求失败: ' + e.message
    }
    return
  }

  // 解锁验证
  try {
    const headers = { 'Content-Type': 'application/json' }
    if (isLoggedIn.value && userToken.value) {
      headers['Authorization'] = `Bearer ${userToken.value}`
    }

    const response = await fetch('/api/private/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify({ password: passwordInput.value })
    })

    const result = await response.json()

    if (response.ok && result.success) {
      isPrivateUnlocked.value = true
      showPasswordModal.value = false
      activeCategory.value = '私密'
      passwordError.value = false
      passwordInput.value = ''
      passwordConfirmInput.value = ''
    } else if (result.needSetup) {
      // 提示需要首次设置
      isPrivateSetupMode.value = true
      passwordError.value = false
      passwordErrorMessage.value = ''
    } else {
      passwordError.value = true
      passwordErrorMessage.value = result.error || '密码错误，请重试'
    }
  } catch (error) {
    console.error('密码验证失败:', error)
    passwordError.value = true
    passwordErrorMessage.value = '请求失败，请稍后重试'
  }
}

// 取消密码输入
const cancelPassword = () => {
  showPasswordModal.value = false
  passwordInput.value = ''
  passwordConfirmInput.value = ''
  passwordError.value = false
  passwordErrorMessage.value = ''
  isPrivateSetupMode.value = false
}

// === 书签导入处理 ===
// 刷新导航数据
const refreshNavData = async () => {
  try {
    navItems.value = await fetchNavItems(userToken.value)
    friendLinksList.value = await fetchFriendLinks()
    console.log('✓ 数据已刷新')
  } catch (error) {
    console.error('✗ 刷新数据失败:', error)
  }
}

// === 网页卡片右键菜单处理 ===
// 处理右键菜单事件
const handleCardContextMenu = ({ event, item }) => {
  contextMenuItem.value = item
  contextMenuX.value = event.clientX
  contextMenuY.value = event.clientY
  contextMenuVisible.value = true
}

// 关闭右键菜单
const closeContextMenu = () => {
  contextMenuVisible.value = false
  contextMenuItem.value = null
}

// === 友情链接右键菜单处理 ===
// 处理友情链接右键菜单事件
const handleFriendLinkContextMenu = (event, link) => {
  event.preventDefault()
  friendContextMenuItem.value = link
  friendContextMenuX.value = event.clientX
  friendContextMenuY.value = event.clientY
  friendContextMenuVisible.value = true
}

// 关闭友情链接右键菜单
const closeFriendContextMenu = () => {
  friendContextMenuVisible.value = false
  friendContextMenuItem.value = null
}

// 获取友情链接右键菜单项
const friendContextMenuItems = computed(() => {
  if (!friendContextMenuItem.value) return []

  return [
    {
      label: '编辑',
      action: () => {
        // 将友情链接转换为网站卡片格式
        const item = {
          id: friendContextMenuItem.value.id,
          name: friendContextMenuItem.value.name,
          url: friendContextMenuItem.value.url,
          desc: friendContextMenuItem.value.desc || '',
          iconUrl: friendContextMenuItem.value.icon || '',
          lanUrl: '',
          darkIcon: false,
          category: '友情链接'
        }
        openEditModal(item)
        closeFriendContextMenu()
      }
    },
    {
      label: '删除',
      action: async () => {
        const confirmed = confirm(`确定要删除「${friendContextMenuItem.value.name}」吗？`)
        if (!confirmed) return

        const adminPassword = await requestAdminPassword()
        if (!adminPassword) return

        try {
          const response = await fetch('/api/websites/delete', {
            method: 'DELETE',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${adminPassword}`
            },
            body: JSON.stringify({ id: friendContextMenuItem.value.id })
          })

          const result = await response.json()

          if (response.ok && result.success) {
            alert(result.message || '删除成功')
            // 重新加载友情链接
            friendLinksList.value = await fetchFriendLinks()
          } else {
            if (response.status === 401) clearAdminPasswordCache()
            alert('删除失败：' + (result.error || result.message))
          }
        } catch (error) {
          alert('删除失败：' + error.message)
        }

        closeFriendContextMenu()
      }
    }
  ]
})

// 获取右键菜单项
const contextMenuItems = computed(() => {
  if (!contextMenuItem.value) return []

  // 生成移动到其他分类的子菜单
  const moveSubmenu = navItems.value
    .filter(cat => cat.category !== contextMenuItem.value?.category)
    .map(cat => ({
      label: cat.category,
      action: () => moveWebsiteToCategory(contextMenuItem.value, cat.category)
    }))

  // 如果当前不是友情链接，添加"友情链接"选项到移动子菜单顶部
  if (contextMenuItem.value.category !== '友情链接') {
    moveSubmenu.unshift({
      label: '友情链接 ⭐',
      action: async () => {
        await moveWebsiteToCategory(contextMenuItem.value, '友情链接')
        // 刷新友情链接列表
        friendLinksList.value = await fetchFriendLinks()
      }
    })
  }

  const hasBlacklist = customOrder.value._frequentBlacklist && customOrder.value._frequentBlacklist.length > 0

  const pinMenuItem = {
    label: isPinned(contextMenuItem.value) ? '取消置顶' : '置顶到常用',
    action: () => togglePin(contextMenuItem.value)
  }

  const quickMoveItem = {
    label: '选择分类移动...',
    action: () => openSingleMoveModal(contextMenuItem.value)
  }

  if (activeCategory.value === 'frequent') {
    const menu = [
      {
        label: '编辑',
        action: () => openEditModal(contextMenuItem.value)
      },
      pinMenuItem,
      {
        label: '从常用中移除',
        action: () => removeFromFrequent(contextMenuItem.value)
      },
      {
        label: '移动到...',
        submenu: moveSubmenu
      },
      quickMoveItem,
      {
        label: '从数据库彻底删除',
        action: () => deleteWebsite(contextMenuItem.value)
      }
    ]
    if (hasBlacklist) {
      menu.push({
        label: '恢复所有被隐藏的常用网站',
        action: restoreAllFrequent
      })
    }
    return menu
  }

  return [
    {
      label: '编辑',
      action: () => openEditModal(contextMenuItem.value)
    },
    pinMenuItem,
    {
      label: '移动到...',
      submenu: moveSubmenu
    },
    quickMoveItem,
    {
      label: '删除',
      action: () => deleteWebsite(contextMenuItem.value)
    }
  ]
})

// 从常用中移除（加入黑名单）
const removeFromFrequent = (item) => {
  const blacklist = [...(customOrder.value._frequentBlacklist || [])]
  if (!blacklist.includes(item.url)) {
    blacklist.push(item.url)
    customOrder.value = {
      ...customOrder.value,
      _frequentBlacklist: blacklist
    }
    // 保存到 localStorage
    localStorage.setItem('navCustomOrder', JSON.stringify(customOrder.value))
    // 调度同步到云端
    scheduleSync()
    
    // 触发常用列表刷新
    draggablesList.value = [...filteredItems.value]
  }
}

// 恢复所有被隐藏的常用网站（清空黑名单）
const restoreAllFrequent = () => {
  customOrder.value = {
    ...customOrder.value,
    _frequentBlacklist: []
  }
  // 保存到 localStorage
  localStorage.setItem('navCustomOrder', JSON.stringify(customOrder.value))
  // 调度同步到云端
  scheduleSync()
  
  // 触发常用列表刷新
  draggablesList.value = [...filteredItems.value]
  alert('已成功恢复所有被隐藏的常用网站！')
}

// 打开编辑弹窗
const openEditModal = (item) => {
  editForm.value = {
    id: item.id,
    name: item.name,
    url: item.url,
    desc: item.desc || '',
    iconUrl: item.iconUrl || '',
    lanUrl: item.lanUrl || '',
    darkIcon: item.darkIcon || false,
    isPublic: item.isPublic !== false,
    category: (activeCategory.value === 'nav-search' || activeCategory.value === 'frequent' || activeCategory.value === 'favorites' || activeCategory.value.startsWith('__group__:'))
      ? navItems.value.find(cat => cat.items.some(i => i.id === item.id))?.category || ''
      : activeCategory.value
  }

  // 解析文字图标
  if (isTextIcon(item.iconUrl)) {
    editIconType.value = 'text'
    const config = parseTextIcon(item.iconUrl)
    editTextIconForm.text = config.text
    editTextIconForm.color = config.color
    editTextIconForm.bgColor = config.bgColor
    editTextIconForm.radius = config.radius !== undefined ? config.radius : 8
  } else {
    editIconType.value = 'image'
    editTextIconForm.text = item.name.slice(0, 2).toUpperCase()
    editTextIconForm.color = '#ffffff'
    editTextIconForm.bgColor = '#3b82f6'
    editTextIconForm.radius = 8
  }

  showEditModal.value = true
}

// 保存编辑
const saveEdit = async () => {
  const authHeaders = await getWriteAuthHeaders()
  if (!authHeaders) return

  // 针对文字图标拼装字符串
  const submitData = { ...editForm.value }
  if (editIconType.value === 'text') {
    submitData.iconUrl = buildTextIconString({
      text: editTextIconForm.text.trim() || editForm.value.name.slice(0, 2).toUpperCase(),
      color: editTextIconForm.color,
      bgColor: editTextIconForm.bgColor,
      radius: editTextIconForm.radius
    })
  } else {
    if (isTextIcon(submitData.iconUrl)) {
      submitData.iconUrl = ''
    }
  }

  try {
    const response = await fetch('/api/websites/update', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify(submitData)
    })

    const result = await response.json()

    if (response.ok && result.success) {
      alert(result.message || '保存成功')
      showEditModal.value = false
      // 重新加载数据
      await refreshNavData()
    } else {
      if (response.status === 401) clearAdminPasswordCache()
      alert('保存失败：' + (result.error || result.message))
    }
  } catch (error) {
    alert('保存失败：' + error.message)
  }
}

// 打开添加网站弹窗
const openAddWebsiteModal = () => {
  const defaultCategory = resolvedAddCategory.value
  
  addWebsiteForm.value = {
    name: '',
    url: '',
    desc: '',
    category: defaultCategory,
    iconUrl: '',
    lanUrl: '',
    darkIcon: false
  }
  addWebsiteError.value = ''
  showAddWebsiteModal.value = true
}

// 提交添加网站
const submitAddWebsite = async (formData) => {
  if (!formData.name || !formData.url) {
    addWebsiteError.value = '请填写网站名称和链接'
    return
  }

  const authHeaders = await getWriteAuthHeaders()
  if (!authHeaders) return

  addWebsiteLoading.value = true
  addWebsiteError.value = ''

  try {
    const response = await fetch('/api/websites/add', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify(formData)
    })

    const result = await response.json()

    if (response.ok && result.success) {
      showAddWebsiteModal.value = false
      syncStatus.value = { type: 'success', message: '✅ 添加成功' }
      setTimeout(() => syncStatus.value = null, 2000)
      
      // 重新加载数据
      await refreshNavData()
      
      // 如果添加的分类不是当前分类，且不是常用/收藏/搜索，则切换到该分类
      if (activeCategory.value !== 'frequent' && 
          activeCategory.value !== 'favorites' && 
          activeCategory.value !== 'nav-search' &&
          activeCategory.value !== formData.category) {
        activeCategory.value = formData.category
      }
    } else {
      if (response.status === 401) clearAdminPasswordCache()
      addWebsiteError.value = result.error || result.message || '添加失败'
    }
  } catch (error) {
    addWebsiteError.value = '网络错误：' + error.message
  } finally {
    addWebsiteLoading.value = false
  }
}

// 删除网站
const deleteWebsite = async (item) => {
  const confirmMsg = isAdminBaseMode.value
    ? `【站长底座模式】确定要从全局公共底座中彻底删除「${item.name}」吗？所有用户都将受影响！`
    : `确定要删除「${item.name}」吗？`
  const confirmed = confirm(confirmMsg)

  if (!confirmed) return

  const authHeaders = await getWriteAuthHeaders()
  if (!authHeaders) return

  try {
    const response = await fetch('/api/websites/delete', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify({ id: item.id })
    })

    const result = await response.json()

    if (response.ok && result.success) {
      alert(result.message || '删除成功')
      // 重新加载数据
      await refreshNavData()
    } else {
      if (response.status === 401) clearAdminPasswordCache()
      alert('删除失败：' + (result.error || result.message))
    }
  } catch (error) {
    alert('删除失败：' + error.message)
  }
}

// 移动网站到其他分类
const moveWebsiteToCategory = async (item, targetCategory) => {
  const authHeaders = await getWriteAuthHeaders()
  if (!authHeaders) return

  try {
    // 特殊处理：移动到友情链接时，执行复制操作（保留原记录）
    if (targetCategory === '友情链接') {
      const response = await fetch('/api/websites/add', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({
          name: item.name,
          url: item.url,
          desc: item.desc || '',
          iconUrl: item.iconUrl || '',
          lanUrl: item.lanUrl || '',
          darkIcon: item.darkIcon || false,
          category: '友情链接'
        })
      })

      const result = await response.json()

      if (response.ok && result.success) {
        syncStatus.value = { type: 'success', message: `✅ 已复制到「友情链接」` }
        setTimeout(() => syncStatus.value = null, 2000)
        // 重新加载数据
        await refreshNavData()
      } else {
        if (response.status === 401) clearAdminPasswordCache()
        alert('复制失败：' + (result.error || result.message))
      }
    } else {
      // 正常移动：更新现有记录的分类
      const response = await fetch('/api/websites/update', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({
          id: item.id,
          name: item.name,
          url: item.url,
          desc: item.desc || '',
          iconUrl: item.iconUrl || '',
          lanUrl: item.lanUrl || '',
          darkIcon: item.darkIcon || false,
          category: targetCategory
        })
      })

      const result = await response.json()

      if (response.ok && result.success) {
        syncStatus.value = { type: 'success', message: `✅ 已移动到「${targetCategory}」` }
        setTimeout(() => syncStatus.value = null, 2000)
        // 重新加载数据
        await refreshNavData()
      } else {
        if (response.status === 401) clearAdminPasswordCache()
        alert('移动失败：' + (result.error || result.message))
      }
    }
  } catch (error) {
    alert('操作失败：' + error.message)
  }
}

// === 云同步功能 ===
// 保存同步 token
watch(syncAuthToken, () => {
  localStorage.setItem('syncAuthToken', syncAuthToken.value)
})

// 复制同步 ID
const copyAuthToken = () => {
  navigator.clipboard.writeText(syncAuthToken.value)
  syncStatus.value = { type: 'success', message: 'ID 已复制' }
  setTimeout(() => syncStatus.value = null, 2000)
}

// 编辑 ID 相关状态
const isEditingId = ref(false)
const editingId = ref('')

// 开始编辑 ID
const startEditId = () => {
  editingId.value = syncAuthToken.value
  isEditingId.value = true
}

// 保存 ID
const saveId = () => {
  const newId = editingId.value.trim()
  if (!newId) {
    syncStatus.value = { type: 'error', message: '❌ ID 不能为空' }
    setTimeout(() => syncStatus.value = null, 2000)
    return
  }
  syncAuthToken.value = newId
  isEditingId.value = false
  syncStatus.value = { type: 'success', message: '✅ ID 已更新' }
  setTimeout(() => syncStatus.value = null, 2000)
}

// 取消编辑 ID
const cancelEditId = () => {
  editingId.value = ''
  isEditingId.value = false
}

// 同步调度（合并多次变更）
const scheduleSync = () => {
  syncDirty = true
  if (syncTimer) {
    clearTimeout(syncTimer)
  }
  syncTimer = setTimeout(() => {
    syncTimer = null
    flushSync()
  }, SYNC_DEBOUNCE_MS)
}

const flushSync = async () => {
  if (!syncDirty) return
  if (isSyncing.value) {
    syncPending = true
    return
  }
  syncDirty = false
  await syncToCloud()
}

// 上传到云端
const syncToCloud = async () => {
  if (isSyncing.value) {
    syncPending = true
    return
  }
  if (syncTimer) {
    clearTimeout(syncTimer)
    syncTimer = null
  }
  syncDirty = false
  syncPending = false
  isSyncing.value = true
  try {
    // 从 localStorage 读取最新的分类顺序（确保是最新值）
    const latestCategoryOrder = JSON.parse(localStorage.getItem('navCategoryOrder') || '[]')

    const syncHeaders = { 'Content-Type': 'application/json' }
    if (userToken.value) {
      syncHeaders['Authorization'] = `Bearer ${userToken.value}`
    }

    const response = await fetch(`${API_BASE}/api/sync/save`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: syncHeaders,
      body: JSON.stringify({
        favorites: [...favorites.value],
        order: customOrder.value,
        categoryOrder: latestCategoryOrder,  // 使用从 localStorage 读取的最新值
        visits: visitHistory.value,
        clicks: clickCounts.value,
        pinned: pinnedUrls.value,
        preferences: exportPreferences(),
        timestamp: Date.now()
      })
    })

    const result = await response.json()
    console.log('📤 云端返回结果:', result)

    if (response.ok && result.success) {
      syncStatus.value = { type: 'success', message: '✅ 已同步到云端' }
      setTimeout(() => {
        syncStatus.value = null
        showSyncModal.value = false
      }, 2000)
    } else {
      console.error('❌ 同步失败:', result)
      syncStatus.value = { type: 'error', message: '❌ ' + (result.error || '同步失败') }
    }
  } catch (error) {
    console.error('❌ 网络错误:', error)
    syncStatus.value = { type: 'error', message: '❌ 网络错误: ' + error.message }
  } finally {
    isSyncing.value = false
    if (syncPending || syncDirty) {
      syncPending = false
      scheduleSync()
    }
  }
}

// 从云端恢复
const syncFromCloud = async () => {
  isSyncing.value = true
  try {
    const syncHeaders = userToken.value ? { 'Authorization': `Bearer ${userToken.value}` } : {}
    const response = await fetch(`${API_BASE}/api/sync/read`, {
      credentials: 'same-origin',
      headers: syncHeaders
    })
    const data = await response.json()

    console.log('📥 从云端读取的数据:', data)
    console.log('📥 云端的 categoryOrder:', data.categoryOrder)

    if (response.ok && data.favorites) {
      // 更新本地数据
      favorites.value = new Set(data.favorites)
      customOrder.value = data.order || {}
      categoryOrder.value = data.categoryOrder || []
      visitHistory.value = data.visits || {}
      clickCounts.value = data.clicks || {}
      if (Array.isArray(data.pinned)) {
        pinnedUrls.value = data.pinned
        localStorage.setItem('navPinnedUrls', JSON.stringify(data.pinned))
      }
      if (data.preferences) {
        applyPreferences(data.preferences)
      }

      console.log('✓ 已应用 categoryOrder 到响应式变量:', categoryOrder.value)
      console.log('✓ categoryOrder 类型:', typeof categoryOrder.value, '是否为数组:', Array.isArray(categoryOrder.value))
      console.log('✓ categoryOrder 长度:', categoryOrder.value.length)

      // 保存到 localStorage
      localStorage.setItem('navFavorites', JSON.stringify(data.favorites))
      localStorage.setItem('navCustomOrder', JSON.stringify(data.order))
      localStorage.setItem('navCategoryOrder', JSON.stringify(data.categoryOrder))
      localStorage.setItem('navVisits', JSON.stringify(data.visits))
      localStorage.setItem('navClickCounts', JSON.stringify(data.clicks))

      console.log('✓ 已保存 categoryOrder 到 localStorage')

      // 验证 localStorage 是否正确保存
      const savedOrder = localStorage.getItem('navCategoryOrder')
      console.log('✓ 从 localStorage 验证读取:', savedOrder ? JSON.parse(savedOrder) : 'null')

      // 强制刷新显示
      draggablesList.value = [...filteredItems.value]

      console.log('✓ 当前 sortedNavItems 的顺序:', sortedNavItems.value.map(item => item.category))

      syncStatus.value = { type: 'success', message: '✅ 已从云端恢复' }
      setTimeout(() => {
        syncStatus.value = null
        showSyncModal.value = false
      }, 2000)
    } else {
      syncStatus.value = { type: 'error', message: '❌ ' + (data.error || '恢复失败') }
    }
  } catch (error) {
    syncStatus.value = { type: 'error', message: '❌ 网络错误: ' + error.message }
  } finally {
    isSyncing.value = false
  }
}


// === 拖拽排序逻辑 ===
// 拖拽列表的响应式数据
const draggablesList = ref([])

// 处理拖拽结束事件
const onDragEnd = (evt, categoryKey) => {
  const { oldIndex, newIndex } = evt

  // 如果位置没有变化，直接返回
  if (oldIndex === newIndex) return

  // vuedraggable 已经自动更新了 draggablesList，我们只需要从中提取新的顺序
  // 这比使用 oldIndex/newIndex 手动更新更可靠
  customOrder.value[categoryKey] = draggablesList.value.map(item => item.id || item.url)

  // 保存到 localStorage（暂不同步到云端，等点击"完成拖拽"按钮时再同步）
  localStorage.setItem('navCustomOrder', JSON.stringify(customOrder.value))
}

// 根据自定义排序对项目进行排序
const sortItemsByCustomOrder = (items, categoryKey) => {
  const order = customOrder.value[categoryKey]
  if (!order || order.length === 0) return items

  // 创建项目映射
  const itemMap = {}
  items.forEach(item => {
    const key = item.id || item.url
    itemMap[key] = item
  })

  // 按照自定义顺序返回
  const sortedItems = []
  order.forEach(key => {
    if (itemMap[key]) {
      sortedItems.push(itemMap[key])
      delete itemMap[key]
    }
  })

  // 添加新添加的项（不在自定义排序中的）
  Object.values(itemMap).forEach(item => {
    sortedItems.push(item)
  })

  return sortedItems
}

// === 逻辑函数 ===
const switchEngine = (engine) => {
  currentEngine.value = engine
  showEngineList.value = false

  // 检查是否选择了导航搜索
  isNavSearchMode.value = engine.isLocal === true

  // 如果切换到导航搜索，自动切换到"常用"分类以显示所有结果
  if (isNavSearchMode.value) {
    activeCategory.value = 'nav-search'
  } else if (activeCategory.value === 'nav-search') {
    // 如果从导航搜索切换到其他引擎，恢复到"常用"分类
    activeCategory.value = 'frequent'
  }
}

const handleSearch = () => {
  // 如果是导航搜索模式，不执行外部搜索
  if (isNavSearchMode.value) return

  if (!searchQuery.value) return
  const encoded = encodeURIComponent(searchQuery.value)
  const template = currentEngine.value.url || ''
  const targetUrl = template.includes('{query}')
    ? template.replace(/\{query\}/g, encoded)
    : template + encoded
  if (!isSafeHttpUrl(targetUrl)) return
  window.open(targetUrl, '_blank', 'noopener,noreferrer')
}

const getIconSrc = (item) => {
  if (item.iconUrl) {
    if (item.iconUrl.startsWith('/') || item.iconUrl.startsWith('data:') || item.iconUrl.startsWith('text-icon:')) {
      return item.iconUrl
    }
    if (item.iconUrl.includes('google.com/s2/favicons') || item.iconUrl.includes('favicon.im')) {
      try {
        const host = new URL(item.url || item.iconUrl).hostname.replace(/^www\./, '')
        if (host) return `/api/icon?domain=${host}`
      } catch (e) {}
    }
    return item.iconUrl
  }
  try {
    let domain = item.url || ''
    if (!domain.startsWith('http')) domain = 'https://' + domain
    const hostname = new URL(domain).hostname.replace(/^www\./, '')
    return hostname ? `/api/icon?domain=${hostname}` : 'https://cdnjs.cloudflare.com/ajax/libs/twemoji/14.0.2/72x72/1f310.png'
  } catch (e) {
    return 'https://cdnjs.cloudflare.com/ajax/libs/twemoji/14.0.2/72x72/1f310.png'
  }
}

const handleImageError = (e) => {
  e.target.src = 'https://cdnjs.cloudflare.com/ajax/libs/twemoji/14.0.2/72x72/1f310.png'
}

// 筛选逻辑
const filteredItems = computed(() => {
  let items = []

  const allowedCategories = isLoggedIn.value
    ? navItems.value
    : navItems.value.filter(c => c.category !== '我的服务' && c.category !== '私密')

  if (activeCategory.value === 'nav-search') {
    // 导航搜索模式：跨所有分类搜索，并附上完整分类路径
    allowedCategories.forEach(category => {
      if (category.category === '私密' && !isPrivateUnlocked.value) {
        return
      }
      category.items.forEach(item => {
        items.push({ ...item, _categoryPath: category.category })
      })
    })
  } else if (activeCategory.value.startsWith('__group__:')) {
    // 一级分组聚合视图：展示该分组下所有子分类的网站
    const groupName = activeCategory.value.slice('__group__:'.length)
    const groupNode = categoryTree.value.find(g => g.group === groupName)
    if (groupNode) {
      groupNode.categories.forEach(subCat => {
        if (subCat.category === '私密' && !isPrivateUnlocked.value) return
        subCat.items.forEach(item => {
          items.push({ ...item, _categoryPath: subCat.category })
        })
      })
    }
  } else if (activeCategory.value === 'frequent') {
    // 常用：置顶项优先，再按点击量排序，取前 frequentLimit 个
    const seenUrls = new Set()
    const blacklist = customOrder.value._frequentBlacklist || []
    allowedCategories.forEach(category => {
      category.items.forEach(item => {
        if (!seenUrls.has(item.url)) {
          seenUrls.add(item.url)
          if (!blacklist.includes(item.url)) {
            items.push(item)
          }
        }
      })
    })
    const pinnedSet = new Set(pinnedUrls.value)
    const limit = Number(themeSettings.value.frequentLimit) || 16
    items = items
      .sort((a, b) => {
        const aPin = pinnedSet.has(a.url)
        const bPin = pinnedSet.has(b.url)
        if (aPin && !bPin) return -1
        if (!aPin && bPin) return 1
        if (aPin && bPin) {
          return pinnedUrls.value.indexOf(a.url) - pinnedUrls.value.indexOf(b.url)
        }
        return (clickCounts.value[b.url] || 0) - (clickCounts.value[a.url] || 0)
      })
      .slice(0, limit)
  } else if (activeCategory.value === 'favorites') {
    // 我的收藏：显示所有收藏的项目
    allowedCategories.forEach(category => {
      category.items.forEach(item => {
        if (isFavorite(item)) {
          items.push(item)
        }
      })
    })
    // 应用自定义排序
    items = sortItemsByCustomOrder(items, 'favorites')
  } else {
    // 普通分类
    const category = allowedCategories.find(c => c.category === activeCategory.value)
    if (category) {
      // 如果是私密分类且未解锁，返回空数组
      if (category.category === '私密' && !isPrivateUnlocked.value) {
        return []
      }
      items = category.items
      // 应用自定义排序
      items = sortItemsByCustomOrder(items, activeCategory.value)
    }
  }

  // 搜索过滤（支持标题、描述、URL、内网地址及完整分类路径）
  if (debouncedQuery.value.trim()) {
    const query = debouncedQuery.value.toLowerCase()
    items = items.filter(item =>
      item.name.toLowerCase().includes(query) ||
      (item.url && item.url.toLowerCase().includes(query)) ||
      (item.lanUrl && item.lanUrl.toLowerCase().includes(query)) ||
      (item.desc && item.desc.toLowerCase().includes(query)) ||
      (item._categoryPath && item._categoryPath.toLowerCase().includes(query))
    )
  }

  return items
})

// 是否启用拖拽（常用、导航搜索、分组聚合和批量管理模式下不启用拖拽）
const enableDrag = computed(() => {
  return (
    activeCategory.value !== 'frequent' &&
    activeCategory.value !== 'nav-search' &&
    !activeCategory.value.startsWith('__group__:') &&
    !isBatchMode.value
  )
})

// 监听搜索查询变化，更新防抖后的搜索词
watch(searchQuery, (value) => {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
  }
  if (!value) {
    debouncedQuery.value = ''
    return
  }
  searchDebounceTimer = setTimeout(() => {
    debouncedQuery.value = value
  }, SEARCH_DEBOUNCE_MS)
})

// 监听自定义引擎变化，若当前选中引擎被删除则回退到默认引擎
watch(allSearchEngines, (engines) => {
  if (!engines.some(e => e.name === currentEngine.value?.name)) {
    currentEngine.value = engines[0]
  }
})

// 监听过滤结果变化，更新拖拽数组
watch(filteredItems, () => {
  draggablesList.value = [...filteredItems.value]
}, { immediate: true })
</script>

<style>
/* 拖拽样式 */
.ghost-card {
  opacity: 0.4;
  background: rgba(168, 85, 247, 0.1);
  border: 2px dashed rgba(168, 85, 247, 0.5);
}

.dragging-card {
  transform: scale(1.05) rotate(2deg);
  box-shadow: 0 20px 40px rgba(168, 85, 247, 0.4);
  z-index: 100;
}

.chosen-card {
  cursor: grabbing !important;
}
</style>