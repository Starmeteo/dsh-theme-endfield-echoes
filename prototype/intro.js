(() => {
  const chapters = new Map([
    ['engine', '机械之声'], ['mortals', '尘世之声'], ['self', '自我之声'],
    ['nature', '自然之声'], ['life', '生灵之声']
  ])
  const artBase = new URL('../plugin/assets/chapters/', document.currentScript.src)
  const assembleTime = 1320
  const disperseTime = 840
  let active = null

  function smooth(t) {
    t = Math.max(0, Math.min(1, t))
    return t * t * (3 - 2 * t)
  }

  function makeFragments() {
    const columns = 15
    const rows = 31
    const fragments = []
    // Each particle carries the pixels of the tile it will occupy in the portrait.
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        const seed = Math.sin((row * columns + col + 1) * 53.73) * 5853.34
        const noise = seed - Math.floor(seed)
        fragments.push({
          u: col / columns, v: row / rows, du: 1 / columns, dv: 1 / rows,
          angle: noise * Math.PI * 2, reach: 0.53 + (noise * 3.8 % 1) * 0.37,
          delay: 130 + (1 - row / rows) * 145 + noise * 320
        })
      }
    }
    return fragments
  }

  const fragments = makeFragments()

  function drawOrbit(ctx, view, art, sweep, opacity) {
    ctx.clearRect(0, 0, view.width, view.height)
    const cx = art.left + art.width / 2
    const cy = art.top + art.height * 0.47
    const orbitWidth = Math.min(view.width * 0.46, art.height * 1.02)
    ctx.lineWidth = 1
    for (let i = 0; i < 3; i++) {
      const radius = orbitWidth * (1 - i * 0.047)
      ctx.beginPath()
      ctx.strokeStyle = 'rgba(230, 185, 102, ' + (opacity * (i ? 0.32 : 0.85)) + ')'
      ctx.ellipse(cx, cy, radius, radius * (0.265 + i * 0.018),
        -0.34 + i * 0.018, -Math.PI * 0.2, -Math.PI * 0.2 + Math.PI * 2 * sweep)
      ctx.stroke()
    }
  }

  function drawParticles(ctx, view, art, portrait, time, dispersing) {
    const fade = dispersing ? 1 : 1 - smooth((time - 1000) / 320)
    const sourceWidth = portrait.naturalWidth ?? portrait.width
    const sourceHeight = portrait.naturalHeight ?? portrait.height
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
        const h = art.height * p.dv * size
        ctx.globalAlpha = fade * size
        ctx.drawImage(portrait, p.u * sourceWidth, p.v * sourceHeight,
          p.du * sourceWidth, p.dv * sourceHeight, x - w / 2, y - h / 2, w + 0.4, h + 0.4)
      }
      ctx.globalAlpha = fade * (1 - size) * (dispersing ? phase : 0.32 + phase * 0.68)
      ctx.fillStyle = p.reach > 0.72 ? '#ffdf96' : '#be985f'
      ctx.fillRect(x, y, (1.2 + p.reach * 2.1) * (1 + loose * 0.8), 1.3)
    }
    ctx.globalAlpha = 1
  }

  window.previewEchoesIntro = function previewEchoesIntro({ chapter = 'self', title } = {}) {
    if (!chapters.has(chapter)) chapter = 'self'
    const previousFocus = active?.previousFocus || document.activeElement
    active?.dismiss(false)
    const dialog = document.createElement('dialog')
    dialog.className = 'echoes-intro'
    dialog.dataset.phase = 'assembling'
    dialog.setAttribute('aria-label', '篇章开场预演')
    dialog.innerHTML = `
      <div class="echoes-intro-vignette" aria-hidden="true"></div>
      <canvas class="echoes-intro-canvas" aria-hidden="true"></canvas>
      <button class="echoes-intro-figure" type="button" disabled>
        <img class="echoes-intro-portrait echoes-intro-idle" alt="" />
        <img class="echoes-intro-portrait echoes-intro-color" alt="" />
        <span class="echoes-intro-labels">
          <img class="echoes-intro-emblem echoes-intro-emblem-idle" alt="" />
          <img class="echoes-intro-emblem echoes-intro-emblem-lit" alt="" />
          <strong class="echoes-intro-title"></strong>
        </span>
      </button>
      <span class="echoes-intro-hint">点选人物进入</span>
      <button class="echoes-intro-skip" type="button" autofocus>跳过 <kbd>Esc</kbd></button>`
    const figure = dialog.querySelector('.echoes-intro-figure')
    const idlePortrait = figure.querySelector('.echoes-intro-idle')
    const colorPortrait = figure.querySelector('.echoes-intro-color')
    const displayTitle = title || chapters.get(chapter)
    idlePortrait.src = new URL(chapter + '-idle.png', artBase).href
    colorPortrait.src = new URL(chapter + '.png', artBase).href
    figure.querySelector('.echoes-intro-emblem-idle').src = new URL(chapter + '-emblem-idle.png', artBase).href
    figure.querySelector('.echoes-intro-emblem-lit').src = new URL(chapter + '-emblem.png', artBase).href
    figure.querySelector('.echoes-intro-title').textContent = displayTitle
    figure.setAttribute('aria-label', '进入' + displayTitle)
    const skip = dialog.querySelector('.echoes-intro-skip')
    const canvas = dialog.querySelector('canvas')
    const ctx = canvas.getContext('2d')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let raf = 0
    let closed = false
    let view
    let art
    let particlesFrom = idlePortrait
    let start = performance.now()

    function measureArt(element) {
      const bounds = element.getBoundingClientRect()
      return { left: bounds.left - view.left, top: bounds.top - view.top, width: bounds.width, height: bounds.height }
    }

    function resize() {
      view = dialog.getBoundingClientRect()
      art = measureArt(figure)
      const scale = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.round(view.width * scale)
      canvas.height = Math.round(view.height * scale)
      ctx?.setTransform(scale, 0, 0, scale, 0, 0)
      if (ctx && dialog.dataset.phase === 'ready') drawOrbit(ctx, view, art, 1, 0.7)
    }
    function awaitEntry() {
      cancelAnimationFrame(raf)
      dialog.dataset.phase = 'ready'
      figure.disabled = false
      if (ctx) drawOrbit(ctx, view, art, 1, 0.7)
    }
    function frame(now) {
      if (closed) return
      const time = now - start
      const dispersing = dialog.dataset.phase === 'dispersing'
      if (dispersing && time >= disperseTime) return dismiss()
      if (!dispersing && time >= assembleTime) return awaitEntry()
      const sweep = dispersing ? 1 : smooth(time / 730)
      const opacity = dispersing ? 0.85 * (1 - smooth(time / disperseTime)) : 0.20 + sweep * 0.50
      drawOrbit(ctx, view, art, sweep, opacity)
      drawParticles(ctx, view, art, particlesFrom, time, dispersing)
      raf = requestAnimationFrame(frame)
    }
    function enterChapter() {
      if (dialog.dataset.phase !== 'ready') return
      if (reducedMotion.matches || !ctx) return dismiss()
      // A click can land halfway through the 320 ms crossfade. Carry that
      // exact mix into the shatter instead of jumping to a finished image.
      if (idlePortrait.naturalWidth && colorPortrait.naturalWidth) {
        const snapshot = document.createElement('canvas')
        snapshot.width = idlePortrait.naturalWidth
        snapshot.height = idlePortrait.naturalHeight
        const blend = snapshot.getContext('2d')
        blend.drawImage(idlePortrait, 0, 0)
        blend.globalAlpha = Number.parseFloat(getComputedStyle(colorPortrait).opacity)
        blend.drawImage(colorPortrait, 0, 0)
        particlesFrom = snapshot
      }
      art = measureArt(figure)
      dialog.dataset.phase = 'dispersing'
      start = performance.now()
      frame(start)
    }
    function dismiss(restoreFocus = true) {
      if (closed) return
      closed = true
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      reducedMotion.removeEventListener('change', handleMotion)
      if (dialog.open) dialog.close()
      dialog.remove()
      active = null
      if (restoreFocus && previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
    }
    function handleMotion() {
      if (reducedMotion.matches) {
        if (dialog.dataset.phase === 'dispersing') dismiss()
        else awaitEntry()
      }
    }
    active = { dismiss, previousFocus }
    figure.addEventListener('click', enterChapter)
    skip.addEventListener('click', () => dismiss())
    dialog.addEventListener('keydown', event => {
      event.stopPropagation()
      if (event.key === 'Tab') {
        event.preventDefault()
        const target = dialog.dataset.phase === 'ready' && document.activeElement === skip ? figure : skip
        target.focus({ preventScroll: true })
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        dismiss()
      }
    })
    dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss() })
    dialog.addEventListener('close', () => dismiss())
    document.body.append(dialog)
    dialog.showModal()
    skip.focus({ preventScroll: true })
    resize()
    window.addEventListener('resize', resize)
    reducedMotion.addEventListener('change', handleMotion)
    if (reducedMotion.matches || !ctx) {
      awaitEntry()
    } else {
      raf = requestAnimationFrame(frame)
    }
  }
})()
