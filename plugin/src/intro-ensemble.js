function mountEnsembleIntro(root, options) {
  const { cast, art, chapters } = options
  const keys = cast.order
  const clamp = (value) => Math.max(0, Math.min(1, value))
  const ease = (value) => { const t = clamp(value); return t * t * (3 - 2 * t) }
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const lifetime = new AbortController()
  const listen = { signal: lifetime.signal }
  const useEntryWave = options.startAtSelection === true
  root.toggleAttribute('data-entry-wave', useEntryWave)
  root.innerHTML = `
    <div class="ef-encore-dark" aria-hidden="true"></div>
    <div class="ef-encore-paper" aria-hidden="true"></div>
    <div class="ef-encore-light" aria-hidden="true"></div>
    <svg class="ef-encore-picture" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"></svg>
    <div class="ef-encore-lens" aria-hidden="true"></div>
    <div class="ef-encore-cut" aria-hidden="true"></div>
    ${useEntryWave ? INTRO_ENTRY_WAVE : '<canvas class="ef-encore-particles" aria-hidden="true"></canvas>'}
    <div class="ef-encore-heading"><h2 id="ef-encore-title"></h2></div>
    <div class="ef-encore-programme" role="group" aria-labelledby="ef-encore-title"></div>
    <p class="ef-encore-status" role="status"></p>`

  const picture = root.querySelector('.ef-encore-picture')
  const canvas = root.querySelector('.ef-encore-particles')
  const programme = root.querySelector('.ef-encore-programme')
  const heading = root.querySelector('#ef-encore-title')
  const status = root.querySelector('.ef-encore-status')

  function svg(parent, name, attributes = {}) {
    const child = document.createElementNS('http://www.w3.org/2000/svg', name)
    for (const [key, value] of Object.entries(attributes)) child.setAttribute(key, value)
    parent.append(child)
    return child
  }

  function addArt(parent, attributes = {}) {
    return svg(parent, 'use', { href: '#ef-encore-art', ...attributes })
  }

  const defs = svg(picture, 'defs')
  svg(defs, 'image', { id: 'ef-encore-art', width: cast.width, height: cast.height, href: art })
  const feather = svg(defs, 'radialGradient', { id: 'ef-encore-face-feather' })
  svg(feather, 'stop', { offset: '44%', 'stop-color': 'white' })
  svg(feather, 'stop', { offset: '100%', 'stop-color': 'black' })
  const scene = svg(picture, 'g')
  const plate = addArt(scene, { class: 'ef-encore-plate' })
  const actors = svg(scene, 'g')

  const figures = new Map(keys.map((key, index) => {
    const person = cast.cast[key]
    const [fx, fy] = person.focus
    const clipId = `ef-encore-${key}-clip`
    const faceId = `ef-encore-${key}-face`
    svg(svg(defs, 'clipPath', { id: clipId }), 'path', { d: person.path, 'clip-rule': 'evenodd' })
    const faceMask = svg(defs, 'mask', { id: faceId, maskUnits: 'userSpaceOnUse', x: fx - 78, y: fy - 92, width: 156, height: 184 })
    svg(faceMask, 'ellipse', { cx: fx, cy: fy, rx: 78, ry: 92, fill: 'url(#ef-encore-face-feather)' })
    const group = svg(actors, 'g', { class: 'ef-encore-actor', 'data-chapter': key })
    const color = svg(group, 'g', { class: 'ef-encore-color', 'clip-path': `url(#${clipId})` })
    addArt(color)
    const face = addArt(svg(svg(group, 'g', { 'clip-path': `url(#${clipId})` }), 'g', { mask: `url(#${faceId})` }))
    const ink = svg(group, 'path', { class: 'ef-encore-ink', d: person.path, 'fill-rule': 'evenodd' })
    const hit = svg(group, 'path', { class: 'ef-encore-hit', d: person.path, 'fill-rule': 'evenodd', 'data-chapter': key })
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'ef-encore-choice'
    button.dataset.chapter = key
    button.disabled = true
    button.innerHTML = '<span class="ef-encore-number" aria-hidden="true"></span><span class="ef-encore-name"></span><small></small>'
    button.firstElementChild.textContent = chapters[key].index || String(index + 1).padStart(2, '0')
    programme.append(button)
    return [key, { group, face, color, ink, hit, button }]
  }))

  let phase = 'loading'
  let stopped = false
  let fallback = false
  let imageSettled = false
  let portraitTimer
  let exitTimer
  let frameId = 0
  let lastTick = 0
  let elapsed = 0
  let width = 1
  let height = 1
  let hovered = null
  let focused = null
  let selected = null
  let visit
  let particles = []
  let context

  function setPhase(next) {
    phase = next
    root.dataset.phase = next
    sync()
  }

  function spotlight() {
    const active = selected || hovered || focused
    for (const [key, { group, button }] of figures) {
      group.toggleAttribute('data-highlight', key === active)
      button.toggleAttribute('data-highlight', key === active)
    }
  }

  function view(frame) {
    const scale = Math.min(width / cast.width, height / cast.height) * frame.camera.zoom
    const centerY = height * 0.46
    scene.setAttribute('transform', `translate(${width / 2} ${centerY}) scale(${scale}) rotate(${frame.camera.roll}) translate(${-frame.camera.x} ${-frame.camera.y})`)
    return { scale, centerY, camera: frame.camera }
  }

  function paint() {
    const frame = planIntroFrame(phase === 'cinematic' ? elapsed : Infinity, width, height, cast)
    root.dataset.cue = frame.cue
    root.style.setProperty('--ef-encore-parallax', `${(cast.width / 2 - frame.camera.x) / cast.width * 27}%`)
    root.style.setProperty('--ef-encore-ink', frame.tint)
    root.style.setProperty('--ef-encore-cut-x', `${-68 + 133 * frame.tint}%`)
    root.style.setProperty('--ef-encore-cut-alpha', String(clamp(1 - Math.abs(frame.tint - 0.42) * 3.8) * 0.65))
    // Keep fine hair and backlighting in the source close-up before handing
    // off to independent performers. Rejoin the source at their shared mark.
    const closeup = phase === 'cinematic' ? 1 - ease((elapsed - 730) / 540) : 0
    const ensemble = phase === 'cinematic' && frame.cue === 'ensemble' ? ease((elapsed - 4450) / 455) : 0
    plate.style.opacity = String(Math.max(closeup, ensemble) * (1 - frame.tint))
    root.style.setProperty('--ef-encore-vignette', String(closeup))
    visit = view(frame)
    for (const [key, { group, face, color, ink }] of figures) {
      const spot = frame.spots[key]
      const [fx, fy] = cast.cast[key].focus
      const chosen = phase === 'exiting' && key === selected
      const punch = chosen ? ease(elapsed / 220) : 0
      group.setAttribute('transform', `translate(${spot.x} ${spot.y - punch * 12}) translate(${fx} ${fy}) rotate(${spot.roll}) scale(${spot.scale * (1 + punch * 0.095)}) translate(${-fx} ${-fy})`)
      group.style.opacity = String(spot.opacity * (phase === 'exiting'
        ? chosen ? 1 - ease((elapsed - 160) / 190) : 1 - ease(elapsed / 195) * 0.85 : 1))
      face.style.opacity = String(clamp(spot.faceLift / 4))
      face.setAttribute('transform', `translate(0 ${-spot.faceLift}) rotate(${-spot.faceLift * 0.22} ${fx} ${fy})`)
      color.style.setProperty('--ef-encore-color-base', String((1 - frame.tint) * (key === 'self' ? 1 - closeup : 1)))
      ink.style.setProperty('--ef-encore-ink-base', String(frame.tint))
    }
    return frame
  }

  function seedParticles(key) {
    const silhouette = new Path2D(cast.cast[key].path)
    const [x, y, w, h] = cast.cast[key].bounds
    const step = Math.max(16, Math.sqrt(w * h / 370))
    const palette = ['#fff2cf', '#d8a967', '#8b80ad', '#41466e', '#f8e4a7']
    let random = 13
    const next = () => { random = (Math.imul(random, 1664525) + 1013904223) >>> 0; return random / 4294967296 }
    const pieces = []
    for (let px = x; px < x + w; px += step) {
      for (let py = y; py < y + h; py += step) {
        const sx = px + next() * step, sy = py + next() * step
        if (!context.isPointInPath(silhouette, sx, sy, 'evenodd')) continue
        const energy = 0.34 + next() * 0.66
        const crop = step * (0.55 + next() * 0.36)
        const edge = crop / 2
        const textured = [-edge, edge].every(dx => [-edge, edge].every(dy => context.isPointInPath(silhouette, sx + dx, sy + dy, 'evenodd')))
        pieces.push({ x: sx, y: sy, crop, textured, energy, dir: next() < 0.5 ? -1 : 1, up: next() - 0.62,
          delay: next() * 105, color: palette[Math.floor(next() * palette.length)] })
      }
    }
    return pieces
  }

  function sizeCanvas() {
    if (!context) return
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
  }

  function burst() {
    if (!context || !visit) return
    const { scale, centerY, camera } = visit
    context.clearRect(0, 0, width, height)
    for (const piece of particles) {
      const t = clamp((elapsed - 110 - piece.delay) / 620)
      if (t <= 0 || t >= 1) continue
      const spread = 1 - (1 - t) ** 2
      const x = width / 2 + (piece.x - camera.x) * scale + piece.dir * spread * width * piece.energy * 0.55
      const y = centerY + (piece.y - camera.y) * scale + piece.up * height * spread * 0.55
      context.globalAlpha = (1 - t) * clamp(t * 18) * 0.92
      if (piece.textured && t < 0.66) {
        const edge = piece.crop / 2
        const w = Math.max(2.5, piece.crop * scale * (1.18 - spread * 0.44))
        const h = Math.max(1.5, w * (0.85 - spread * 0.6))
        context.drawImage(source, piece.x - edge, piece.y - edge, piece.crop, piece.crop, x - w / 2, y - h / 2, w, h)
      } else {
        context.fillStyle = piece.color
        context.fillRect(x, y, (6 + 27 * spread) * piece.energy, 1 + 4 * (1 - spread))
      }
    }
    context.globalAlpha = 1
  }

  function finish() {
    if (stopped) return
    dispose()
    options.onDone()
  }

  function tick(now) {
    if (stopped) return
    elapsed += lastTick ? Math.min(56, now - lastTick) : 0
    lastTick = now
    if (phase === 'cinematic' && paint().ready) {
      setPhase('ready')
      paint()
      return
    }
    if (phase === 'exiting') {
      if (elapsed >= 790) { finish(); return }
      paint()
      burst()
      root.style.setProperty('--ef-encore-out', String(ease((elapsed - 460) / 330)))
    }
    frameId = requestAnimationFrame(tick)
  }

  function choose(key) {
    if (phase !== 'ready' || !options.canEnter()) return
    selected = key
    setPhase('exiting')
    spotlight()
    options.onChoose(key)
    if (fallback || motion.matches) { finish(); return }
    if (useEntryWave) {
      const bounds = figures.get(key).hit.getBoundingClientRect()
      root.style.setProperty('--ef-video-focus-x', `${(bounds.left + bounds.width / 2) / width * 100}%`)
      root.style.setProperty('--ef-video-focus-y', `${(bounds.top + bounds.height * .23) / height * 100}%`)
      exitTimer = setTimeout(finish, 790)
      return
    }
    context = canvas.getContext('2d')
    if (context && typeof Path2D !== 'undefined') particles = seedParticles(key)
    sizeCanvas()
    lastTick = elapsed = 0
    frameId = requestAnimationFrame(tick)
  }

  function sync() {
    if (stopped) return
    const language = options.language()
    const copy = options.copy()
    const available = phase === 'ready' && options.canEnter()
    root.toggleAttribute('data-available', available)
    heading.textContent = copy.chooseFigure
    status.textContent = !options.canEnter() ? copy.starting : phase === 'loading' ? copy.preparing : ''
    for (const [key, { button }] of figures) {
      const meta = chapters[key]
      button.querySelector('.ef-encore-name').textContent = meta[language === 'zh' ? 'roleZh' : 'roleEn']
      button.querySelector('small').textContent = meta[language]
      button.toggleAttribute('data-previous', key === options.previous())
      button.disabled = !available
    }
  }

  function handleKey(event) {
    const tab = event.key === 'Tab'
    const next = event.key === 'ArrowRight' || event.key === 'ArrowLeft'
    if (!tab && !next) return false
    if (!root.hasAttribute('data-available')) return tab
    const buttons = keys.map((key) => figures.get(key).button)
    const current = buttons.indexOf(document.activeElement)
    const step = (tab ? event.shiftKey : event.key === 'ArrowLeft') ? -1 : 1
    const index = current === -1 ? step < 0 ? buttons.length - 1 : 0 : (current + step + buttons.length) % buttons.length
    buttons[index].focus({ preventScroll: true })
    return true
  }

  function resize() {
    width = Math.max(1, root.clientWidth)
    height = Math.max(1, root.clientHeight)
    picture.setAttribute('viewBox', `0 0 ${width} ${height}`)
    sizeCanvas()
    if (phase !== 'loading' && !fallback) paint()
  }

  function settleImage(success) {
    if (stopped || imageSettled) return
    imageSettled = true
    clearTimeout(portraitTimer)
    fallback = !success
    root.toggleAttribute('data-fallback', fallback)
    setPhase(fallback || options.startAtSelection || motion.matches ? 'ready' : 'cinematic')
    if (!fallback) paint()
    if (phase === 'cinematic') frameId = requestAnimationFrame(tick)
  }

  function onMotionChange() {
    if (!motion.matches) return
    if (phase === 'cinematic') {
      cancelAnimationFrame(frameId)
      setPhase('ready')
      paint()
    } else if (phase === 'exiting') finish()
  }

  function dispose() {
    stopped = true
    cancelAnimationFrame(frameId)
    clearTimeout(portraitTimer)
    clearTimeout(exitTimer)
    lifetime.abort()
    observer.disconnect()
  }

  for (const [key, { hit, button }] of figures) {
    for (const target of [hit, button]) {
      target.addEventListener('pointerenter', (event) => {
        if (event.pointerType !== 'touch' && phase === 'ready') { hovered = key; spotlight() }
      }, listen)
      target.addEventListener('pointerleave', () => { if (hovered === key) { hovered = null; spotlight() } }, listen)
      target.addEventListener('click', () => choose(key), listen)
    }
    button.addEventListener('focus', () => { focused = key; hovered = null; spotlight() }, listen)
    button.addEventListener('blur', () => { if (focused === key) { focused = null; spotlight() } }, listen)
  }

  const observer = new ResizeObserver(resize)
  observer.observe(root)
  motion.addEventListener('change', onMotionChange, listen)
  resize()
  sync()
  const source = new Image()
  source.src = art
  portraitTimer = setTimeout(() => settleImage(false), options.waitLimitMs)
  void source.decode().then(() => settleImage(source.naturalWidth > 0), () => settleImage(false))
  return { dispose, handleKey, sync }
}
