// Both DSH carriers serve these packaged assets from the same origin as the UI.
import { lstat, open } from 'node:fs/promises'
import { dirname, extname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { installSystemAudio } from './src/system-audio-server.js'

const ROOT = fileURLToPath(new URL('./assets/', import.meta.url))
const PREFIX = '/endfield-echoes/media'
const TYPES = new Map([
  ['.mp3', 'audio/mpeg'],
  ['.mp4', 'video/mp4'],
  ['.ttf', 'font/ttf'],
  ['.woff2', 'font/woff2'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
])

export const inject = ['webServer']

// The media elements request a single range at a time. A server may ignore
// other units and multipart requests and return a normal full representation.
function byteRange(header, length) {
  if (!header || !header.startsWith('bytes=') || header.includes(',')) return undefined
  const match = /^bytes=(\d*)-(\d*)$/.exec(header)
  if (!match || (!match[1] && !match[2]) || !length) return null
  if (!match[1]) {
    const suffix = Number(match[2])
    return suffix ? { start: Math.max(0, length - suffix), end: length - 1 } : null
  }
  const start = Number(match[1])
  const end = match[2] ? Math.min(Number(match[2]), length - 1) : length - 1
  return start <= end ? { start, end } : null
}

async function serveMedia(method, url, rangeHeader) {
  if (method !== 'GET' && method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
  }

  let pathname
  try {
    pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname)
  } catch {
    return new Response(null, { status: 400 })
  }
  if (!pathname.startsWith(PREFIX + '/')) return new Response(null, { status: 404 })
  const name = pathname.slice(PREFIX.length + 1)
  const type = TYPES.get(extname(name).toLowerCase())
  const normalAsset = /^(audio|fonts|img|covers|chapters)\/[\w-]+\.[a-z0-9]+$/i.test(name)
  const localOpening = /^intro\/(opening\.mp4|color\.webp)$/.test(name)
  if (!type || !(normalAsset || localOpening)) {
    return new Response(null, { status: 404 })
  }

  let file
  try {
    const path = join(ROOT, name)
    // The package itself can be linked by DSH. Its two asset path components
    // must be an actual directory and file within that linked package.
    const [root, folder, entry] = await Promise.all([lstat(ROOT), lstat(dirname(path)), lstat(path)])
    if (!root.isDirectory() || !folder.isDirectory() || !entry.isFile()) return new Response(null, { status: 404 })
    file = await open(path, 'r')
  } catch {
    return new Response(null, { status: 404 })
  }

  let streaming = false
  try {
    const info = await file.stat()
    if (!info.isFile()) return new Response(null, { status: 404 })
    const range = byteRange(rangeHeader, info.size)
    if (range === null) {
      return new Response(null, { status: 416, headers: { 'content-range': 'bytes */' + info.size } })
    }
    const headers = {
      'content-type': type,
      'accept-ranges': 'bytes',
      'cache-control': 'private, no-cache',
      'x-content-type-options': 'nosniff',
      'content-length': String(range ? range.end - range.start + 1 : info.size),
    }
    if (range) headers['content-range'] = 'bytes ' + range.start + '-' + range.end + '/' + info.size
    const init = { status: range ? 206 : 200, headers }
    if (method === 'HEAD' || !info.size) return new Response(null, init)
    const body = Readable.toWeb(file.createReadStream(range))
    streaming = true
    return new Response(body, init)
  } finally {
    if (!streaming) await file.close()
  }
}

async function handleHttp(request, response) {
  const result = await serveMedia(request.method, request.url, request.headers.range)
  response.writeHead(result.status, Object.fromEntries(result.headers))
  if (result.body) await pipeline(Readable.fromWeb(result.body), response)
  else response.end()
}

export function apply(ctx) {
  const web = ctx.webServer
  // Classic dispatches Node HTTP handlers. Newer hosts expose Fetch resources
  // to both the HTTP listener and their in-process resource reader.
  const responder = typeof web.readResource === 'function'
    ? { resource: (request) => serveMedia(request.method, request.url, request.headers.get('range')) }
    : { handler: handleHttp }
  ctx.effect(() => web.register({ kind: 'prefix', path: PREFIX, ...responder }))
  installSystemAudio(ctx)
}
