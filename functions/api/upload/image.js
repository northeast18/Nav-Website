import {
  authorizeWriteRequest,
  jsonResponse,
  corsOptionsResponse
} from '../_middleware.js'

const ALLOWED_MIME_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
  'image/avif': 'avif'
}

// 上传图片到 R2 (兼容 PicList 命名格式，严格 MIME 白名单禁止 SVG)
export async function onRequest(context) {
  const { request, env } = context

  // CORS
  if (request.method === 'OPTIONS') {
    return corsOptionsResponse(['POST', 'OPTIONS'])
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  // 仅允许管理员上传图片（含限流与常量时间校验）
  const auth = await authorizeWriteRequest(request, env, {
    allowUser: false,
    allowAdmin: true,
    rateLimitAction: 'admin'
  })
  if (!auth.authorized) {
    return auth.response
  }

  try {
    const formData = await request.formData()
    const file = formData.get('file')

    if (!file) {
      return jsonResponse({ error: '未找到文件' }, 400)
    }

    // 严格 MIME 白名单校验（禁止 image/svg+xml 以防存储型 XSS）
    const mimeType = String(file.type || '').split(';')[0].trim().toLowerCase()
    const ext = ALLOWED_MIME_EXT[mimeType]
    if (!ext) {
      return jsonResponse({
        error: '不支持的图片格式，仅允许 PNG、JPG、WEBP、GIF、ICO、AVIF'
      }, 400)
    }

    // 验证文件大小 (限制 2MB)
    if (file.size > 2 * 1024 * 1024) {
      return jsonResponse({ error: '图片大小不能超过 2MB' }, 400)
    }

    const arrayBuffer = await file.arrayBuffer()
    const hashBuffer = await crypto.subtle.digest('MD5', arrayBuffer)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')

    const date = new Date()
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const key = `${year}/${month}/${hashHex}.${ext}`

    await env.NAV_IMAGES.put(key, arrayBuffer, {
      httpMetadata: {
        contentType: mimeType
      },
      customMetadata: {
        originalName: file.name || `image.${ext}`,
        uploadedBy: 'Nav-Website'
      }
    })

    const url = `/api/img/${key}`

    return jsonResponse({
      success: true,
      url: url,
      message: '上传成功'
    })

  } catch (error) {
    console.error('上传图片失败:', error)
    return jsonResponse({
      error: '上传失败',
      message: error.message
    }, 500)
  }
}
