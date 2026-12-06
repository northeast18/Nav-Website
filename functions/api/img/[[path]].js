const SAFE_BITMAP_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/avif'
])

// 从 R2 获取并展示图片（含路径穿越防护与 SVG 沙箱头）
export async function onRequest(context) {
  const { env, params } = context

  const pathArray = params.path
  if (!Array.isArray(pathArray) || pathArray.length === 0) {
    return new Response('Not Found', { status: 404 })
  }

  // 路径段安全校验：拒绝空段、. / .. 穿越以及反斜杠/空字节
  for (const segment of pathArray) {
    const seg = String(segment)
    if (
      !seg ||
      seg === '.' ||
      seg === '..' ||
      seg.includes('..') ||
      seg.includes('\\') ||
      seg.includes('\0')
    ) {
      return new Response('Bad Request', { status: 400 })
    }
  }

  const key = pathArray.join('/')

  try {
    const object = await env.NAV_IMAGES.get(key)

    if (object === null) {
      return new Response('Image Not Found', { status: 404 })
    }

    const headers = new Headers()
    object.writeHttpMetadata(headers)
    if (object.httpEtag) {
      headers.set('etag', object.httpEtag)
    }

    headers.set('Cache-Control', 'public, max-age=86400')
    headers.set('X-Content-Type-Options', 'nosniff')

    const contentType = (headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase()
    if (!SAFE_BITMAP_TYPES.has(contentType)) {
      headers.set('Content-Security-Policy', "default-src 'none'; sandbox")
      if (!contentType.startsWith('image/')) {
        headers.set('Content-Disposition', 'attachment')
      }
    }

    return new Response(object.body, {
      headers
    })

  } catch (error) {
    console.error('获取图片失败:', error)
    return new Response('Internal Error', { status: 500 })
  }
}
