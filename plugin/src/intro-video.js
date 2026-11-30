function mountVideoIntro(root, options) {
  const { targets, chapters, playVideo = true, allowInteraction = true } = options
  const { width: sourceWidth, height: sourceHeight, order } = targets
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const lifetime = new AbortController()
  const listen = { signal: lifetime.signal }
  root.classList.add('ef-video-opening')
  root.dataset.entryWave = ''
  root.innerHTML = `
    <div class="ef-video-stage">
      <video class="ef-video-image" aria-hidden="true" playsinline preload="auto"></video>
      <canvas class="ef-video-still" aria-hidden="true" hidden></canvas>
      <canvas class="ef-video-motion" aria-hidden="true"></canvas>
      <div class="ef-video-dim" aria-hidden="true"></div>
      <canvas class="ef-video-ambience" aria-hidden="true"></canvas>
      <svg class="ef-video-targets" aria-hidden="true"></svg>
      <canvas class="ef-video-light" aria-hidden="true"></canvas>
      ${INTRO_ENTRY_WAVE}
      <div class="ef-video-choices" role="group" aria-labelledby="ef-video-instructions"></div>
      <p id="ef-video-instructions" class="ef-video-instructions" role="status"></p>
    </div>
    <p class="ef-video-loading" role="status"></p>`

  const stage = root.querySelector('.ef-video-stage')
  const video = root.querySelector('video')
  const still = root.querySelector('.ef-video-still')
  const overlay = root.querySelector('.ef-video-targets')
  const choices = root.querySelector('.ef-video-choices')
  const instructions = root.querySelector('.ef-video-instructions')
  const loading = root.querySelector('.ef-video-loading')
  video.muted = video.defaultMuted = true
  video.disablePictureInPicture = video.disableRemotePlayback = true
  overlay.setAttribute('viewBox', `0 0 ${sourceWidth} ${sourceHeight}`)

  function svg(parent, name, attributes) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', name)
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
    parent.append(node)
    return node
  }

  const defs = svg(overlay, 'defs', {})
  const coloredStill = svg(defs, 'image', { id: 'ef-video-color-source', width: sourceWidth, height: sourceHeight })
  const feather = svg(defs, 'filter', { id: 'ef-video-feather', x: '-10%', y: '-10%', width: '120%', height: '120%' })
  svg(feather, 'feGaussianBlur', { stdDeviation: 4 })
  const waveform = [2, 3, 3, 6, 4, 8, 12, 6, 15, 9, 7, 13, 19, 10, 5, 12, 9, 5, 7, 3, 4, 2, 2]
  const actors = order.map((key, index) => {
    const geometry = targets.cast[key]
    const id = `ef-video-mask-${key}`
    const clip = svg(defs, 'clipPath', { id })
    svg(clip, 'path', { d: geometry.path, 'clip-rule': 'evenodd' })
    const maskId = `${id}-soft`
    const mask = svg(defs, 'mask', { id: maskId, maskUnits: 'userSpaceOnUse', width: sourceWidth, height: sourceHeight })
    svg(mask, 'path', { d: geometry.path, fill: 'white', 'fill-rule': 'evenodd', filter: 'url(#ef-video-feather)' })
    const group = svg(overlay, 'g', { class: 'ef-video-actor', 'data-chapter': key })
    svg(group, 'use', { href: '#ef-video-color-source', class: 'ef-video-recolor', 'clip-path': `url(#${id})`, mask: `url(#${maskId})` })
    const hit = svg(group, 'path', { d: geometry.path, class: 'ef-video-hit', 'data-chapter': key, 'fill-rule': 'evenodd' })
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'ef-video-choice'
    button.dataset.chapter = key
    const wave = svg(button, 'svg', { class: 'ef-video-waveform', 'aria-hidden': 'true', viewBox: '0 0 104 20', preserveAspectRatio: 'none' })
    svg(wave, 'path', { d: 'M0 10H104', class: 'ef-video-wave-center' })
    const bars = waveform.map((value, i) => {
      const peak = Math.min(19, value * (.74 + .27 * Math.sin(i * .81 + index * 2)))
      const x = 8 + i * 4
      return `M${x} ${10 - peak / 2}v${peak}`
    }).join(' ')
    svg(wave, 'path', { d: bars, class: 'ef-video-wave-bars' })
    button.append(document.createElement('strong'), document.createElement('small'))
    choices.append(button)
    return { key, group, hit, button }
  })

  let phase = 'loading'
  let disposed = false
  let fallback
  let began = false
  let seekingFinal = false
  let loadTimer
  let releaseTimer
  let exitTimer
  let sampleFrame = 0
  let captured = false
  let handoffPending = false
  let highlighted = null
  let selected = null
  let surfaceWidth = 1
  let surfaceHeight = 1
  let motionTime = 0
  const motion = createVideoStageMotion(root.querySelector('.ef-video-motion'), root.querySelector('.ef-video-light'), targets)
  const ambience = createVideoStageEffects(root.querySelector('.ef-video-ambience'), targets, elapsed => {
    motionTime = elapsed
    if (root.hasAttribute('data-motion')) motion.paint(motionTime, highlighted)
  })

  function setPhase(next) {
    phase = next
    root.dataset.phase = next
    sync()
  }

  function sync() {
    if (fallback) { fallback.sync(); return }
    if (disposed) return
    const language = options.language()
    const text = options.copy()
    const available = phase === 'ready' && options.canEnter()
    root.toggleAttribute('data-available', available)
    loading.textContent = phase === 'loading' ? text.preparing : ''
    instructions.textContent = available ? text.chooseFigure : ''
    for (const { key, button } of actors) {
      const entry = chapters[key]
      button.querySelector('strong').textContent = entry[language === 'zh' ? 'roleZh' : 'roleEn']
      button.querySelector('small').textContent = entry[language]
      button.disabled = !available
    }
  }

  function highlight(key) {
    highlighted = key
    if (key) {
      const [x, y] = targets.cast[key].focus
      root.dataset.focus = key
      root.style.setProperty('--ef-video-focus-x', `${x / sourceWidth * 100}%`)
      root.style.setProperty('--ef-video-focus-y', `${y / sourceHeight * 100}%`)
    } else delete root.dataset.focus
    ambience.spotlight(key)
    for (const actor of actors) {
      const active = actor.key === key
      actor.group.toggleAttribute('data-highlight', active)
      actor.button.toggleAttribute('data-highlight', active)
    }
  }

  function finish() {
    if (disposed) return
    dispose()
    options.onDone()
  }

  function pauseOnLastFrame() {
    if (!Number.isFinite(video.duration) || video.duration <= 0) { showFallback(); return }
    seekingFinal = true
    video.pause()
    // The packaged local cut ends on the chosen source frame. Stay just
    // inside its final sample when seeking for the reduced-motion path.
    video.currentTime = Math.max(0, video.duration - 0.006)
  }

  function captureStill() {
    const surface = still.getContext('2d', { alpha: false })
    if (!surface) return false
    try { surface.drawImage(video, 0, 0, sourceWidth, sourceHeight) }
    catch { return false }
    return true
  }

  function trackVideoFrame(_now, { mediaTime }) {
    sampleFrame = 0
    if (disposed || seekingFinal || handoffPending || captured) return
    // The local cut is 30 fps. This window includes only the last sample.
    if (video.duration - mediaTime < .05) captured = captureStill()
    if (!captured) sampleFrame = video.requestVideoFrameCallback(trackVideoFrame)
  }

  function enableSelection() {
    if (disposed || fallback || handoffPending || phase === 'ready' || phase === 'exiting') return
    if (!allowInteraction) { finish(); return }
    handoffPending = true
    clearTimeout(loadTimer)
    video.pause()
    if (!captured && !captureStill()) { showFallback(); return }
    // Blend the same decoded pixels over the video briefly. The two browser
    // layers can sample differently when the viewport is a fractional scale.
    still.hidden = false
    root.dataset.still = ''
    root.dataset.interface = ''
    setPhase('ready')
    updateAmbience()
    releaseTimer = setTimeout(() => {
      video.hidden = true
      releaseVideo()
    }, reducedMotion.matches ? 0 : 185)
  }

  function start() {
    if (disposed || fallback || began) return
    began = true
    if (video.videoWidth !== sourceWidth || video.videoHeight !== sourceHeight) { showFallback(); return }
    if (allowInteraction) {
      still.width = sourceWidth
      still.height = sourceHeight
    }
    if (reducedMotion.matches || !playVideo) {
      if (allowInteraction) pauseOnLastFrame()
      else finish()
    } else void video.play().catch(() => {
      if (disposed || fallback || phase !== 'loading') return
      if (allowInteraction) pauseOnLastFrame()
      else finish()
    })
  }

  function resize() {
    const scale = Math.min(root.clientWidth / sourceWidth, root.clientHeight / sourceHeight)
    const ratio = window.devicePixelRatio || 1
    const size = value => Math.max(1 / ratio, Math.floor(value * ratio + 0.000001) / ratio)
    const offset = value => Math.round(value * ratio / 2) / ratio
    surfaceWidth = size(sourceWidth * scale)
    surfaceHeight = size(sourceHeight * scale)
    // Both surfaces meet the same physical pixel edges, including the matte
    // boundary at fractional mobile sizes and scaled Windows displays.
    stage.style.left = `${offset(root.clientWidth - surfaceWidth)}px`
    stage.style.top = `${offset(root.clientHeight - surfaceHeight)}px`
    stage.style.width = `${surfaceWidth}px`
    stage.style.height = `${surfaceHeight}px`
    ambience.resize(surfaceWidth)
  }

  function choose(key) {
    if (phase !== 'ready' || !options.canEnter()) return
    selected = key
    highlight(key)
    if (root.hasAttribute('data-motion') && !reducedMotion.matches) motion.paint(motionTime, key)
    setPhase('exiting')
    ambience.stop(true)
    options.onChoose(key)
    if (reducedMotion.matches) finish()
    else exitTimer = setTimeout(finish, 790)
  }

  function handleKey(event) {
    if (fallback) return fallback.handleKey(event)
    const tab = event.key === 'Tab'
    const arrow = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
    if (!tab && !arrow) return false
    if (!root.hasAttribute('data-available')) return tab
    const current = actors.findIndex(actor => actor.button === document.activeElement)
    const step = (tab ? event.shiftKey : event.key === 'ArrowLeft') ? -1 : 1
    const index = current === -1 ? step < 0 ? actors.length - 1 : 0 : (current + step + actors.length) % actors.length
    actors[index].button.focus({ preventScroll: true })
    return true
  }

  for (const { key, hit, button } of actors) {
    for (const node of [hit, button]) {
      node.addEventListener('pointermove', (event) => {
        if (phase === 'ready' && event.pointerType !== 'touch' && highlighted !== key) highlight(key)
      }, listen)
      node.addEventListener('pointerleave', () => {
        if (phase === 'ready' && highlighted === key) highlight(actors.find(actor => actor.button === document.activeElement)?.key || null)
      }, listen)
      node.addEventListener('click', () => choose(key), listen)
    }
    button.addEventListener('focus', () => highlight(key), listen)
    button.addEventListener('blur', () => { if (!selected && highlighted === key) highlight(null) }, listen)
  }

  function releaseVideo() {
    if (!video.hasAttribute('src')) return
    video.pause()
    video.removeAttribute('src')
    video.load()
  }

  function updateAmbience() {
    if (phase === 'ready' && !reducedMotion.matches && !document.hidden) {
      if (!root.hasAttribute('data-motion') && motion.initialize(still)) root.dataset.motion = ''
      ambience.start(motionTime)
    } else {
      const hold = phase === 'exiting' || document.hidden
      ambience.stop(hold)
      if (!hold) motion.clear()
    }
  }

  function stopVideo() {
    clearTimeout(loadTimer)
    clearTimeout(releaseTimer)
    clearTimeout(exitTimer)
    if (sampleFrame) video.cancelVideoFrameCallback(sampleFrame)
    ambience.stop()
    motion.clear()
    observer.disconnect()
    lifetime.abort()
    releaseVideo()
  }

  function showFallback() {
    if (disposed || fallback) return
    if (!allowInteraction) { finish(); return }
    stopVideo()
    root.classList.remove('ef-video-opening')
    root.removeAttribute('data-available')
    fallback = mountEnsembleIntro(root, { ...options, startAtSelection: true })
  }

  function dispose() {
    if (disposed) return
    disposed = true
    if (fallback) fallback.dispose()
    else stopVideo()
  }

  const observer = new ResizeObserver(resize)
  observer.observe(root)
  resize()
  sync()
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches && phase === 'video') {
      if (allowInteraction) pauseOnLastFrame()
      else finish()
    }
    if (reducedMotion.matches && phase === 'exiting') finish()
    updateAmbience()
  }, listen)
  document.addEventListener('visibilitychange', updateAmbience, listen)
  video.addEventListener('loadeddata', start, listen)
  video.addEventListener('playing', () => {
    clearTimeout(loadTimer)
    if (phase === 'loading' && !seekingFinal) setPhase('video')
    if (allowInteraction && !reducedMotion.matches && !seekingFinal && !captured && !sampleFrame) {
      motion.prepare()
      sampleFrame = video.requestVideoFrameCallback?.(trackVideoFrame) || 0
    }
  }, listen)
  video.addEventListener('waiting', () => {
    if (phase === 'video') {
      clearTimeout(loadTimer)
      loadTimer = setTimeout(showFallback, options.waitLimitMs)
    }
  }, listen)
  video.addEventListener('seeked', () => { if (seekingFinal) enableSelection() }, listen)
  video.addEventListener('ended', enableSelection, listen)
  video.addEventListener('error', showFallback, listen)
  if (options.color && allowInteraction) {
    const image = new Image()
    image.src = options.color
    void image.decode().then(() => {
      if (!disposed && !fallback && image.naturalWidth === sourceWidth && image.naturalHeight === sourceHeight) {
        coloredStill.setAttribute('href', options.color)
        root.dataset.colorReady = ''
      }
    }, () => {})
  }
  loadTimer = setTimeout(showFallback, options.waitLimitMs)
  video.src = options.clip
  return { dispose, handleKey, sync }
}
