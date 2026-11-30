// Inlined into the browser client by scripts/build.mjs.
function mountIntro(root, options) {
  root.innerHTML = [
    '<div class="ef-intro-vignette" aria-hidden="true"></div>',
    '<canvas class="ef-intro-canvas" aria-hidden="true"></canvas>',
    '<button class="ef-intro-figure" type="button" aria-describedby="ef-intro-instructions" disabled>',
    '  <img class="ef-intro-portrait ef-intro-idle" alt="">',
    '  <img class="ef-intro-portrait ef-intro-color" alt="">',
    '  <span class="ef-intro-labels">',
    '    <img class="ef-intro-emblem ef-intro-emblem-idle" alt="">',
    '    <img class="ef-intro-emblem ef-intro-emblem-lit" alt="">',
    '    <strong class="ef-intro-title"></strong>',
    '  </span>',
    '</button>',
    '<span class="ef-intro-hint" id="ef-intro-instructions" role="status"></span>',
  ].join('')

  const figure = root.querySelector('.ef-intro-figure')
  const idle = root.querySelector('.ef-intro-idle')
  const color = root.querySelector('.ef-intro-color')
  const emblemIdle = root.querySelector('.ef-intro-emblem-idle')
  const emblemLit = root.querySelector('.ef-intro-emblem-lit')
  const hint = root.querySelector('.ef-intro-hint')
  const canvas = root.querySelector('.ef-intro-canvas')
  const context = canvas.getContext('2d')
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')

  idle.src = options.idle
  color.src = options.color
  emblemIdle.src = options.emblemIdle
  emblemLit.src = options.emblem

  const assembleTime = 1320
  const disperseTime = 840
  const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t) }

  const columns = 15
  const rows = 31
  const fragments = []
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const seed = Math.sin((row * columns + col + 1) * 53.73) * 5853.34
      const noise = seed - Math.floor(seed)
      fragments.push({
        u: col / columns, v: row / rows, du: 1 / columns, dv: 1 / rows,
        angle: noise * Math.PI * 2, reach: 0.53 + (noise * 3.8 % 1) * 0.37,
        delay: 130 + (1 - row / rows) * 145 + noise * 320,
      })
    }
  }

  let view
  let art
  let raf = 0
  let portraitTimer
  let closed = false
  let portraitReady = false
  let portraitFailed = false
  let particlesFrom = idle
  let start = 0

  const measure = (element) => {
    const bounds = element.getBoundingClientRect()
    return { left: bounds.left - view.left, top: bounds.top - view.top, width: bounds.width, height: bounds.height }
  }

  function drawOrbit(opacity = 0.7) {
    if (!context) return
    context.clearRect(0, 0, view.width, view.height)
    const cx = art.left + art.width / 2
    const cy = art.top + art.height * 0.47
    const orbitWidth = Math.min(view.width * 0.46, art.height * 1.02)
    context.lineWidth = 1
    for (let i = 0; i < 3; i++) {
      const radius = orbitWidth * (1 - i * 0.047)
      context.beginPath()
      context.strokeStyle = 'rgba(230, 185, 102, ' + (opacity * (i ? 0.32 : 0.85)) + ')'
      context.ellipse(cx, cy, radius, radius * (0.265 + i * 0.018),
        -0.34 + i * 0.018, 0, Math.PI * 2)
      context.stroke()
    }
  }

  function drawParticles(time, dispersing) {
    if (!context) return
    const fade = dispersing ? 1 : 1 - smooth((time - 1000) / 320)
    const sourceWidth = particlesFrom.naturalWidth || particlesFrom.width
    const sourceHeight = particlesFrom.naturalHeight || particlesFrom.height
    for (const p of fragments) {
      const phase = dispersing
        ? 1 - smooth((time - (p.delay - 130) * 0.28) / 665)
        : smooth((time - p.delay * 0.79) / 850)
      const loose = 1 - phase
      const angle = p.angle + loose * 0.76
      const x = art.left + art.width * (p.u + p.du / 2) + Math.cos(angle) * view.width * p.reach * loose
      const y = art.top + art.height * (p.v + p.dv / 2) + Math.sin(angle) * view.height * p.reach * loose
      const size = dispersing ? phase : smooth((phase - 0.44) / 0.56)
      if (size > 0 && sourceWidth > 0 && sourceHeight > 0) {
        const w = art.width * p.du * size
        const hgt = art.height * p.dv * size
        context.globalAlpha = fade * size
        context.drawImage(particlesFrom, p.u * sourceWidth, p.v * sourceHeight,
          p.du * sourceWidth, p.dv * sourceHeight, x - w / 2, y - hgt / 2, w + 0.4, hgt + 0.4)
      }
      context.globalAlpha = fade * (1 - size) * (dispersing ? phase : 0.32 + phase * 0.68)
      context.fillStyle = p.reach > 0.72 ? '#ffdf96' : '#be985f'
      context.fillRect(x, y, (1.2 + p.reach * 2.1) * (1 + loose * 0.8), 1.3)
    }
    context.globalAlpha = 1
  }

  function resize() {
    if (!context) return
    view = root.getBoundingClientRect()
    art = measure(figure)
    const scale = Math.min(window.devicePixelRatio || 1, 1.5)
    canvas.width = Math.round(view.width * scale)
    canvas.height = Math.round(view.height * scale)
    context.setTransform(scale, 0, 0, scale, 0, 0)
    if (['loading', 'ready', 'waiting'].includes(root.dataset.phase)) drawOrbit()
  }

  function awaitEntry() {
    cancelAnimationFrame(raf)
    root.dataset.phase = 'waiting'
    drawOrbit()
    sync()
  }

  function frame(now) {
    if (closed) return
    const time = now - start
    const dispersing = root.dataset.phase === 'dispersing'
    if (dispersing && time >= disperseTime) { dismiss(); return }
    if (!dispersing && time >= assembleTime) { awaitEntry(); return }
    drawOrbit(dispersing ? 0.7 * (1 - smooth(time / disperseTime)) : 0.7)
    drawParticles(time, dispersing)
    raf = requestAnimationFrame(frame)
  }

  function enterChapter() {
    if (root.dataset.phase !== 'ready') return
    if (portraitFailed || motion.matches || !context) { dismiss(); return }
    const colorOpacity = Number.parseFloat(getComputedStyle(color).opacity)
    if (colorOpacity > 0) {
      const snapshotCanvas = document.createElement('canvas')
      snapshotCanvas.width = idle.naturalWidth
      snapshotCanvas.height = idle.naturalHeight
      const blend = snapshotCanvas.getContext('2d')
      if (blend) {
        blend.drawImage(idle, 0, 0)
        blend.globalAlpha = colorOpacity
        blend.drawImage(color, 0, 0)
        particlesFrom = snapshotCanvas
      }
    }
    art = measure(figure)
    root.dataset.phase = 'dispersing'
    start = performance.now()
    frame(start)
  }

  function dispose() {
    if (closed) return
    closed = true
    cancelAnimationFrame(raf)
    clearTimeout(portraitTimer)
    window.removeEventListener('resize', resize)
    motion.removeEventListener('change', onMotionChange)
    figure.removeEventListener('click', enterChapter)
  }

  function dismiss() {
    if (closed) return
    dispose()
    options.onDone()
  }

  function onMotionChange(event) {
    if (!event.matches) return
    if (root.dataset.phase === 'assembling') awaitEntry()
    else if (root.dataset.phase === 'dispersing') dismiss()
  }

  function sync() {
    if (closed) return
    const hostReady = options.canEnter()
    const phase = root.dataset.phase
    const copy = options.copy()
    const message = !hostReady ? copy.starting
      : portraitFailed ? copy.enterFallback
      : phase === 'loading' && !portraitReady ? copy.preparing : copy.enter
    if (hint.textContent !== message) hint.textContent = message
    if (phase === 'ready' || phase === 'waiting') {
      root.dataset.phase = hostReady ? 'ready' : 'waiting'
      figure.disabled = !hostReady
      return
    }
    if (phase !== 'loading' || !hostReady || !(portraitReady || portraitFailed)) return
    if (portraitFailed || motion.matches || !context) { awaitEntry(); return }
    root.dataset.phase = 'assembling'
    resize()
    start = performance.now()
    frame(start)
  }

  function resolvePortrait(ready) {
    if (closed || portraitReady || portraitFailed) return
    clearTimeout(portraitTimer)
    portraitReady = ready
    portraitFailed = !ready
    if (portraitFailed) {
      root.dataset.portraitFailed = ''
      resize()
    }
    sync()
  }

  figure.addEventListener('click', enterChapter)
  motion.addEventListener('change', onMotionChange)
  resize()
  if (context) window.addEventListener('resize', resize)
  portraitTimer = setTimeout(() => resolvePortrait(false), options.waitLimitMs)
  void Promise.all([color.decode(), emblemLit.decode()]).then(() => {
    if (!closed && color.naturalWidth && emblemLit.naturalWidth) root.dataset.colorReady = ''
  }, () => {})
  void idle.decode().then(() => resolvePortrait(Boolean(idle.naturalWidth)), () => resolvePortrait(false))

  return { dispose, sync }
}
