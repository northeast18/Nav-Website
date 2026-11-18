// Options 页面脚本

document.addEventListener('DOMContentLoaded', async () => {
  // 检查登录状态
  await checkLoginStatus()

  // 登录/注册切换
  document.getElementById('loginTab').addEventListener('click', () => {
    switchAuthMode('login')
  })

  document.getElementById('registerTab').addEventListener('click', () => {
    switchAuthMode('register')
  })

  // 登录表单
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault()
    await handleLogin()
  })

  // 注册表单
  document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault()
    await handleRegister()
  })

  // 保存设置
  document.getElementById('saveSettings').addEventListener('click', async () => {
    const defaultCategory = document.getElementById('defaultCategory').value
    let apiUrl = document.getElementById('apiUrlUser').value.trim()

    if (apiUrl.endsWith('/')) {
      apiUrl = apiUrl.slice(0, -1)
    }
    
    const updates = { defaultCategory }
    if (apiUrl) {
      updates.apiUrl = apiUrl
    }
    
    await chrome.storage.local.set(updates)
    chrome.runtime.sendMessage({ action: 'refreshCategories' }).catch(() => {})
    showMessage('设置已保存！', 'success')
  })

  // 退出登录
  document.getElementById('logout').addEventListener('click', async () => {
    await chrome.storage.local.remove(['userToken', 'currentUser', 'apiUrl'])
    showMessage('已退出登录', 'info')
    await checkLoginStatus()
  })

  // 导入书签
  document.getElementById('importBookmarks').addEventListener('click', () => {
    chrome.tabs.create({ url: 'bookmarks/bookmarks.html' })
  })

  // 修改密码展开/收起
  const toggleChangePassword = document.getElementById('toggleChangePassword')
  if (toggleChangePassword) {
    toggleChangePassword.addEventListener('click', () => {
      const form = document.getElementById('changePasswordForm')
      const arrow = document.getElementById('changePasswordArrow')
      const isHidden = form.classList.toggle('hidden')
      arrow.classList.toggle('open', !isHidden)
      if (!isHidden) {
        document.getElementById('oldPassword').focus()
      }
    })
  }

  // 修改密码表单提交
  const changePasswordForm = document.getElementById('changePasswordForm')
  if (changePasswordForm) {
    changePasswordForm.addEventListener('submit', async (e) => {
      e.preventDefault()
      await handleChangePassword()
    })
  }
})

// 处理修改密码
async function handleChangePassword() {
  const oldPassword = document.getElementById('oldPassword').value
  const newPassword = document.getElementById('newPassword').value
  const confirmNewPassword = document.getElementById('confirmNewPassword').value
  const msgEl = document.getElementById('changePasswordMsg')

  msgEl.className = 'test-result hidden'

  if (newPassword !== confirmNewPassword) {
    msgEl.textContent = '两次输入的新密码不一致'
    msgEl.className = 'test-result error'
    return
  }

  if (newPassword.length < 6) {
    msgEl.textContent = '新密码至少需要 6 个字符'
    msgEl.className = 'test-result error'
    return
  }

  const { userToken, apiUrl } = await chrome.storage.local.get(['userToken', 'apiUrl'])
  if (!userToken || !apiUrl) {
    msgEl.textContent = '未登录或 API 地址未配置'
    msgEl.className = 'test-result error'
    return
  }

  const submitBtn = document.getElementById('submitChangePassword')
  submitBtn.disabled = true
  submitBtn.textContent = '正在修改...'

  try {
    const res = await fetch(`${apiUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${userToken}`
      },
      body: JSON.stringify({ oldPassword, newPassword })
    })

    const data = await res.json()

    if (res.ok && data.success) {
      // 成功后更新本地 userToken 为新会话 Token
      await chrome.storage.local.set({ userToken: data.token })
      msgEl.textContent = '✓ 密码修改成功！登录状态已自动更新。'
      msgEl.className = 'test-result success'
      document.getElementById('oldPassword').value = ''
      document.getElementById('newPassword').value = ''
      document.getElementById('confirmNewPassword').value = ''
    } else {
      msgEl.textContent = data.error || '修改密码失败'
      msgEl.className = 'test-result error'
    }
  } catch (err) {
    msgEl.textContent = '网络错误: ' + err.message
    msgEl.className = 'test-result error'
  } finally {
    submitBtn.disabled = false
    submitBtn.textContent = '确认修改密码'
  }
}

// 切换登录/注册模式
function switchAuthMode(mode) {
  const loginTab = document.getElementById('loginTab')
  const registerTab = document.getElementById('registerTab')
  const loginForm = document.getElementById('loginForm')
  const registerForm = document.getElementById('registerForm')
  const authError = document.getElementById('authError')

  // 隐藏错误信息
  authError.classList.add('hidden')

  if (mode === 'login') {
    loginTab.classList.add('active')
    registerTab.classList.remove('active')
    loginForm.classList.remove('hidden')
    registerForm.classList.add('hidden')
  } else {
    registerTab.classList.add('active')
    loginTab.classList.remove('active')
    registerForm.classList.remove('hidden')
    loginForm.classList.add('hidden')
  }
}

// 处理登录
async function handleLogin() {
  const username = document.getElementById('loginUsername').value.trim()
  const password = document.getElementById('loginPassword').value
  let apiUrl = document.getElementById('apiUrl').value.trim()

  if (apiUrl.endsWith('/')) {
    apiUrl = apiUrl.slice(0, -1)
  }

  if (!username || !password) {
    showError('请输入用户名和密码')
    return
  }

  if (!apiUrl) {
    showError('请输入 API 地址')
    return
  }

  try {
    const response = await fetch(`${apiUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    })

    // 检查响应内容类型
    const contentType = response.headers.get('content-type')
    if (!contentType || !contentType.includes('application/json')) {
      const text = await response.text()
      console.error('API 非 JSON 响应:', text)
      showError(`API 请求异常: 状态码 ${response.status} (${response.statusText})。请检查 API 地址是否正确，或服务器是否正常部署。`)
      return
    }

    const result = await response.json()

    if (response.ok && result.success) {
      // 保存登录信息
      await chrome.storage.local.set({
        userToken: result.token,
        currentUser: { username: result.username, userId: result.userId },
        apiUrl: apiUrl
      })

      showMessage('登录成功！', 'success')
      await checkLoginStatus()
    } else {
      showError(result.error || '登录失败')
    }
  } catch (error) {
    showError('登录失败：' + error.message)
  }
}

// 处理注册
async function handleRegister() {
  const username = document.getElementById('registerUsername').value.trim()
  const password = document.getElementById('registerPassword').value
  let apiUrl = document.getElementById('apiUrlRegister').value.trim()

  if (apiUrl.endsWith('/')) {
    apiUrl = apiUrl.slice(0, -1)
  }

  if (!username || !password) {
    showError('请输入用户名和密码')
    return
  }

  if (username.length < 3) {
    showError('用户名至少需要 3 个字符')
    return
  }

  if (password.length < 6) {
    showError('密码至少需要 6 个字符')
    return
  }

  if (!apiUrl) {
    showError('请输入 API 地址')
    return
  }

  try {
    const response = await fetch(`${apiUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    })

    // 检查响应内容类型
    const contentType = response.headers.get('content-type')
    if (!contentType || !contentType.includes('application/json')) {
      const text = await response.text()
      console.error('API 非 JSON 响应:', text)
      showError(`API 请求异常: 状态码 ${response.status} (${response.statusText})。请检查 API 地址是否正确，或服务器是否正常部署。`)
      return
    }

    const result = await response.json()

    if (response.ok && result.success) {
      // 注册成功，自动登录
      await chrome.storage.local.set({
        userToken: result.token,
        currentUser: { username: result.username, userId: result.userId },
        apiUrl: apiUrl
      })

      showMessage('注册成功！', 'success')
      await checkLoginStatus()
    } else {
      showError(result.error || '注册失败')
    }
  } catch (error) {
    showError('注册失败：' + error.message)
  }
}

// 检查登录状态
async function checkLoginStatus() {
  const { userToken, currentUser, apiUrl } = await chrome.storage.local.get(['userToken', 'currentUser', 'apiUrl'])

  if (userToken && currentUser) {
    // 已登录
    document.getElementById('loginSection').classList.add('hidden')
    document.getElementById('userSection').classList.remove('hidden')
    document.getElementById('bookmarkSection').classList.remove('hidden')

    // 显示用户信息
    document.getElementById('userName').textContent = currentUser.username
    document.getElementById('userAvatar').textContent = currentUser.username.charAt(0).toUpperCase()

    // 动态拉取分类并填充默认分类下拉列表
    if (apiUrl) {
      document.getElementById('apiUrlUser').value = apiUrl
      await loadCategories(apiUrl)
    }

    // 加载默认分类设置（必须在 loadCategories 后执行以便选中）
    const { defaultCategory } = await chrome.storage.local.get(['defaultCategory'])
    if (defaultCategory) {
      // 检查当前 defaultCategory 是否存在于刚加载的列表中
      const select = document.getElementById('defaultCategory')
      const exists = Array.from(select.options).some(opt => opt.value === defaultCategory)
      if (exists) {
        select.value = defaultCategory
      } else {
        // 如果不存在，可能后端分类被删了，或者它是内置默认的（如“私密”）
        // 若要保留旧版可以主动追加
        const opt = document.createElement('option')
        opt.value = defaultCategory
        opt.textContent = defaultCategory
        select.appendChild(opt)
        select.value = defaultCategory
      }
    }

  } else {
    // 未登录
    document.getElementById('loginSection').classList.remove('hidden')
    document.getElementById('userSection').classList.add('hidden')
    document.getElementById('bookmarkSection').classList.add('hidden')
  }
}

// 显示错误信息
function showError(message) {
  const errorEl = document.getElementById('authError')
  errorEl.textContent = message
  errorEl.classList.remove('hidden')
}

// 显示消息
function showMessage(message, type = 'info') {
  const errorEl = document.getElementById('authError')
  errorEl.textContent = message
  errorEl.className = `error-message ${type === 'success' ? 'success-message' : ''}`
  errorEl.classList.remove('hidden')

  if (type === 'success' || type === 'info') {
    setTimeout(() => {
      errorEl.classList.add('hidden')
    }, 3000)
  }
}

// 动态拉取服务器上的最新分类（包含私有分类和自定义排序）
async function loadCategories(apiUrl) {
  try {
    const { userToken } = await chrome.storage.local.get(['userToken'])
    const headers = {}
    if (userToken) {
      headers['Authorization'] = `Bearer ${userToken}`
    }

    const [websitesRes, syncRes] = await Promise.all([
      fetch(`${apiUrl}/api/websites/read`, { headers, cache: 'no-store' }),
      userToken
        ? fetch(`${apiUrl}/api/sync/read`, { headers, cache: 'no-store' }).catch(() => null)
        : Promise.resolve(null)
    ])

    if (websitesRes.ok) {
      const data = await websitesRes.json()
      let categoryOrder = []
      if (syncRes && syncRes.ok) {
        const syncData = await syncRes.json()
        if (Array.isArray(syncData.categoryOrder)) {
          categoryOrder = syncData.categoryOrder
        }
      }

      if (data.navItems) {
        const rawCategories = data.navItems.map(group => group.category).filter(Boolean)
        const hasFriendLinks = rawCategories.includes('友情链接')
        const mainCategories = rawCategories.filter(cat => cat !== '友情链接')
        if (userToken && !mainCategories.includes('私密')) {
          mainCategories.push('私密')
        }

        let sortedCategories = mainCategories
        if (categoryOrder.length > 0) {
          const orderSet = new Set(categoryOrder)
          const ordered = categoryOrder.filter(cat => mainCategories.includes(cat))
          const remaining = mainCategories.filter(cat => !orderSet.has(cat))
          sortedCategories = [...ordered, ...remaining]
        }

        const select = document.getElementById('defaultCategory')
        select.innerHTML = '' // 清空旧列表

        sortedCategories.forEach(cat => {
          const opt = document.createElement('option')
          opt.value = cat
          opt.textContent = cat === '私密' ? '🔒 私密' : cat
          select.appendChild(opt)
        })

        if (hasFriendLinks) {
          const opt = document.createElement('option')
          opt.value = '友情链接'
          opt.textContent = '友情链接 ⭐'
          select.appendChild(opt)
        }
      }
    }
  } catch (error) {
    console.error('拉取分类失败:', error)
  }
}
