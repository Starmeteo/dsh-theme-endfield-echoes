import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const ROUTE = '/api/endfield-system-audio'
const HELPER = fileURLToPath(new URL('../native/system-spectrum-win32-x64.exe', import.meta.url))
const SILENCE = Object.freeze(Array(24).fill(0))
const LEASE_MS = 5000
const STALE_MS = 400
const MAX_LINE = 1024
const NO_STORE = { 'cache-control': 'no-store' }

function json(body, status = 200) {
  return Response.json(body, { status, headers: NO_STORE })
}

// NEXT denies desktop-only query markers for ordinary browsers even when
// browser access is enabled. Its own resolver validates the per-host native
// renderer credential. Probe the denied case too, so a generic host cannot
// accidentally grant access simply by accepting every request.
function desktopCanRead(web, request) {
  if (typeof web.permitsFetch !== 'function') return false
  const url = new URL(request.url)
  url.searchParams.set('dsh-desktop-endfield-audio', '1')
  try {
    if (web.permitsFetch(new Request(url))) return false
    return web.permitsFetch(new Request(url, { headers: request.headers })) === true
  } catch {
    return false
  }
}

function newCapture(web, launch) {
  let current = null
  let disposed = false

  function stop(session) {
    if (session !== current) return
    current = null
    clearTimeout(session.expiry)
    session.helper?.kill()
  }

  function refresh(session) {
    clearTimeout(session.expiry)
    session.expiry = setTimeout(() => stop(session), LEASE_MS)
    session.expiry.unref()
  }

  function start() {
    if (current) return json({ error: 'system-audio-in-use' }, 409)
    const session = {
      lease: randomUUID(),
      state: 'starting',
      bands: SILENCE,
      lastSample: 0,
      helper: null,
      expiry: null,
    }
    current = session
    refresh(session)
    let line = ''
    const unavailable = () => {
      if (session !== current) return
      session.state = 'unavailable'
      session.bands = SILENCE
      session.helper?.kill()
      session.helper = null
    }

    try {
      const helper = launch()
      session.helper = helper
      helper.once('error', unavailable)
      helper.once('exit', unavailable)
      helper.stdout.on('error', unavailable)
      helper.stdout.setEncoding('utf8')
      helper.stdout.on('data', chunk => {
        if (session !== current || session.state === 'unavailable') return
        if (chunk.length > MAX_LINE * 16) { unavailable(); return }
        line += chunk
        let delimiter
        while ((delimiter = line.indexOf('\n')) >= 0) {
          if (delimiter > MAX_LINE) { unavailable(); return }
          let bands
          try { bands = JSON.parse(line.slice(0, delimiter)) } catch { unavailable(); return }
          line = line.slice(delimiter + 1)
          if (!Array.isArray(bands) || bands.length !== SILENCE.length ||
              !bands.every(level => Number.isFinite(level) && level >= 0 && level <= 1)) {
            unavailable()
            return
          }
          session.bands = bands
          session.lastSample = Date.now()
          session.state = 'ready'
        }
        if (line.length > MAX_LINE) unavailable()
      })
    } catch {
      unavailable()
      stop(session)
      return json({ error: 'system-audio-unavailable' }, 503)
    }
    return json({ lease: session.lease, state: session.state, bands: SILENCE })
  }

  return {
    async fetch(request) {
      if (disposed) return json({ error: 'system-audio-unavailable' }, 503)
      if (!desktopCanRead(web, request)) return json({ error: 'desktop-required' }, 403)
      if (request.method === 'GET') {
        const lease = new URL(request.url).searchParams.get('lease')
        if (!current || current.lease !== lease) return json({ error: 'invalid-lease' }, 404)
        const { state, bands, lastSample } = current
        if (state === 'unavailable') {
          stop(current)
          return json({ state, bands: SILENCE }, 503)
        }
        refresh(current)
        return json({ state, bands: Date.now() - lastSample < STALE_MS ? bands : SILENCE })
      }
      if (request.method !== 'POST') return json({ error: 'invalid-method' }, 405)
      let body
      try {
        const text = await request.text()
        if (text.length > 256) return json({ error: 'invalid-request' }, 400)
        body = JSON.parse(text)
      } catch {
        return json({ error: 'invalid-request' }, 400)
      }
      if (disposed) return json({ error: 'system-audio-unavailable' }, 503)
      if (request.signal.aborted) return json({ error: 'request-aborted' }, 409)
      if (body?.action === 'start') return start()
      if (body?.action === 'stop') {
        if (!current || current.lease !== body.lease) return json({ error: 'invalid-lease' }, 404)
        stop(current)
        return new Response(null, { status: 204, headers: NO_STORE })
      }
      return json({ error: 'invalid-action' }, 400)
    },
    dispose() {
      disposed = true
      if (current) stop(current)
    },
  }
}

function launchHelper() {
  return spawn(HELPER, [], {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore'],
  })
}

export function installSystemAudio(ctx, launch = launchHelper) {
  const web = ctx.webServer
  if (process.platform !== 'win32' || process.arch !== 'x64' || typeof web.permitsFetch !== 'function') return
  ctx.inject(['connection'], local => {
    const routes = local.connection.fetch
    if (typeof routes?.register !== 'function') return
    const capture = newCapture(web, launch)
    local.effect(() => capture.dispose)
    routes.register({
      path: ROUTE,
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: capture.fetch,
    })
  })
}
