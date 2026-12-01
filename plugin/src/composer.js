// Keep the editor, control groups and statistics in their native composer.
// The slot supplies an anchor. Only the decorative canvas is added to the row.
function ComposerSpectrumSeat({ triggerController } = {}) {
  const anchor = useRef(null)
  const controller = useRef(null)
  const dock = useRef(null)
  const current = useStore()

  useLayoutEffect(() => {
    const card = anchor.current?.closest('[data-composer-card]')
    const row = anchor.current?.closest('[data-composer-card] > [class$="_row"]')
    if (!row || !card?.closest('[data-composer-seat]') || card.matches('[class*="_cardWorkspaceTrigger"]')) return
    const wrapper = document.createElement('span')
    wrapper.className = 'ef-composer-spectrum'
    wrapper.setAttribute('aria-hidden', 'true')
    const canvas = document.createElement('canvas')
    wrapper.append(canvas)
    row.append(wrapper)
    const spectrum = createComposerSpectrum(canvas, readComposerSignal)
    controller.current = { wrapper, spectrum }
    const readout = decorateComposerDock(card.parentElement?.querySelector(':scope > [data-composer-dock]'))
    dock.current = readout
    return () => {
      readout?.dispose()
      spectrum.dispose()
      wrapper.remove()
      controller.current = null
      dock.current = null
    }
  }, [])

  useLayoutEffect(() => {
    const card = anchor.current?.closest('[data-composer-card]')
    if (card && triggerController) return bindComposerAddMenu(card, triggerController)
  }, [triggerController])

  useLayoutEffect(() => {
    const source = current.systemAudioState === 'ready' ? 'system' : current.playing ? 'chapter' : ''
    if (controller.current) {
      const { wrapper, spectrum } = controller.current
      wrapper.dataset.source = source
      spectrum.setActive(Boolean(source))
      spectrum.refresh()
    }
    dock.current?.setLabel(COPY[current.language].context)
  }, [current.playing, current.systemAudioState, current.language])

  return h('span', { hidden: true, ref: anchor, 'data-ef-composer-spectrum-anchor': '' })
}

function decorateComposerDock(root) {
  if (!root) return
  let button
  let label = ''
  const statSelector = '[data-composer-stat] > button > [class$="_label"]'
  function formatStatistics() {
    for (const reading of root.querySelectorAll(statSelector)) {
      const divider = reading.querySelector(':scope > [class$="_sep"]')
      const first = divider?.previousSibling?.textContent?.trim()
      const second = divider?.nextSibling?.textContent?.trim()
      if (first && second) {
        reading.dataset.efStatPrimary = first
        reading.dataset.efStatSecondary = second
      } else {
        delete reading.dataset.efStatPrimary
        delete reading.dataset.efStatSecondary
      }
    }
  }
  function clear() {
    button?.removeAttribute('data-ef-context-meter')
    button?.style.removeProperty('--ef-context-used')
    button = null
  }
  function sync() {
    formatStatistics()
    const next = root.querySelector('button:has(> svg circle[stroke-dasharray])')
    const ratio = next?.querySelector('svg circle[stroke-dasharray]')?.getAttribute('stroke-dasharray')?.trim().split(/[\s,]+/).map(Number)
    if (button !== next) clear()
    if (!ratio || !Number.isFinite(ratio[0]) || !(ratio[1] > 0)) {
      clear()
      return
    }
    button = next
    button.dataset.efContextMeter = label
    button.style.setProperty('--ef-context-used', Math.max(0, Math.min(100, 100 * ratio[0] / ratio[1])) + '%')
  }
  const changes = new MutationObserver(sync)
  changes.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['stroke-dasharray'] })
  return {
    setLabel(value) { label = value; sync() },
    dispose() {
      changes.disconnect()
      clear()
      for (const reading of root.querySelectorAll(statSelector)) {
        delete reading.dataset.efStatPrimary
        delete reading.dataset.efStatSecondary
      }
    },
  }
}

let themeAnalysis

function prepareThemeAnalysis(element) {
  if (themeAnalysis) {
    if (themeAnalysis.context.state === 'suspended') void themeAnalysis.context.resume().catch(() => {})
    return
  }
  if (typeof AudioContext !== 'function') return
  let context
  try {
    context = new AudioContext()
    const analyser = context.createAnalyser()
    analyser.fftSize = 4096
    analyser.minDecibels = -77
    analyser.maxDecibels = -22
    analyser.smoothingTimeConstant = .72
    const signal = { bins: new Uint8Array(analyser.frequencyBinCount), sampleRate: context.sampleRate }
    const analysis = { context, analyser, signal, ready: false }
    themeAnalysis = analysis
    // A failed or blocked resume must leave the media element on its own
    // output path. Once resumed it can safely supply samples and sound.
    void context.resume().then(() => {
      if (themeAnalysis !== analysis) return
      analyser.connect(context.destination)
      context.createMediaElementSource(element).connect(analyser)
      analysis.ready = true
    }).catch(() => {
      if (themeAnalysis === analysis) themeAnalysis = null
      if (context.state !== 'closed') void context.close().catch(() => {})
    })
  } catch {
    if (context && context.state !== 'closed') void context.close().catch(() => {})
  }
}

function disposeThemeAnalysis() {
  const context = themeAnalysis?.context
  themeAnalysis = null
  if (context && context.state !== 'closed') void context.close().catch(() => {})
}

function readComposerSignal() {
  if (systemCapture?.signal) return systemCapture.signal
  if (!state.playing || !themeAnalysis?.ready || themeAnalysis.context.state !== 'running') return null
  themeAnalysis.analyser.getByteFrequencyData(themeAnalysis.signal.bins)
  return themeAnalysis.signal
}

const systemAudioEndpoint = new URL('/api/endfield-system-audio', document.baseURI)
let systemCapture
let systemAudioDrain = Promise.resolve()

function systemAudioAvailable() {
  return systemAudioEndpoint.protocol === 'dsh-app:' && document.documentElement.hasAttribute('data-windows-titlebar')
}

function systemAudioRequest({ action, lease, signal } = {}) {
  const url = new URL(systemAudioEndpoint)
  if (!action) url.searchParams.set('lease', lease)
  return fetch(url, {
    method: action ? 'POST' : 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
    ...(action && {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, lease }),
      keepalive: action === 'stop',
    }),
  })
}

function stopSystemAudio(next = 'off') {
  const old = systemCapture
  systemCapture = null
  if (old) {
    clearTimeout(old.timer)
    systemAudioDrain = systemAudioDrain.then(() => old.opening).then(() => {
      if (old.lease) return systemAudioRequest({ action: 'stop', lease: old.lease, signal: AbortSignal.timeout(3000) })
    }).catch(() => {})
  }
  if (state.systemAudioState !== next) patch({ systemAudioState: next })
}

function applySystemAudioReading(capture, reading) {
  if (reading.state === 'ready' && Array.isArray(reading.bands) && reading.bands.length === 24 &&
    reading.bands.every((band) => Number.isFinite(band) && band >= 0 && band <= 1)) {
    capture.signal = { levels: reading.bands }
    if (state.systemAudioState !== 'ready') patch({ systemAudioState: 'ready' })
  } else if (reading.state !== 'starting' || performance.now() >= capture.deadline) {
    stopSystemAudio('failed')
    return
  }
  capture.timer = setTimeout(() => void pollSystemAudio(capture), document.hidden ? 750 : 65)
}

async function pollSystemAudio(capture) {
  if (systemCapture !== capture) return
  try {
    const response = await systemAudioRequest({ lease: capture.lease, signal: AbortSignal.timeout(3000) })
    if (!response.ok) throw new Error('System audio response: ' + response.status)
    const reading = await response.json()
    if (systemCapture === capture) applySystemAudioReading(capture, reading)
  } catch {
    if (systemCapture === capture) stopSystemAudio('failed')
  }
}

async function startSystemAudio() {
  if (systemCapture || !systemAudioAvailable()) return
  const capture = {}
  systemCapture = capture
  patch({ systemAudioState: 'starting' })
  try {
    await systemAudioDrain
    if (systemCapture !== capture) return
    capture.deadline = performance.now() + 5000
    capture.opening = systemAudioRequest({ action: 'start', signal: AbortSignal.timeout(4500) }).then(async (response) => {
      if (!response.ok) {
        const fallback = response.status === 404 ? 'unloaded' : response.status === 409 ? 'busy' : 'failed'
        if (systemCapture === capture) stopSystemAudio(fallback)
        return null
      }
      const reading = await response.json()
      if (typeof reading.lease !== 'string' || !reading.lease) throw new Error('Missing system audio lease')
      capture.lease = reading.lease
      return reading
    })
    const reading = await capture.opening
    if (reading && systemCapture === capture) applySystemAudioReading(capture, reading)
  } catch {
    if (systemCapture === capture) stopSystemAudio('failed')
  }
}
