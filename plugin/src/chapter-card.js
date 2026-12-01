// All facets share vertices, so the first cracks and the moving pieces use the same edges.
function prepareChapterGlass(from, to, portrait, cover, impact, dpr) {
  let seed = 82973
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  let nextId = 0
  const point = (u, v) => ({ u, v, id: nextId++, distance: Math.hypot((u - impact.u) * from.w, (v - impact.v) * from.h) })
  const origin = point(impact.u, impact.v)
  const corners = [[0, 0], [1, 0], [1, 1], [0, 1]]
  const perimeter = []
  corners.forEach(([x, y], side) => {
    const [endX, endY] = corners[(side + 1) % 4]
    const divisions = side % 2 ? 5 : 3
    for (let i = 0; i < divisions; i++) {
      const t = (i + (i ? (random() - .5) * .68 : 0)) / divisions
      perimeter.push(point(x + (endX - x) * t, y + (endY - y) * t))
    }
  })
  const rings = [[.09, .23], [.34, .55], [.63, .81]].map(([min, max]) =>
    perimeter.map((edge, i) => {
      const t = min + (max - min) * random()
      // Bend slightly toward an adjacent spoke without crossing the next sliver.
      const bend = (random() - .5) * .12
      const near = perimeter[(i + perimeter.length + (bend < 0 ? -1 : 1)) % perimeter.length]
      const u = edge.u + (near.u - edge.u) * Math.abs(bend)
      const v = edge.v + (near.v - edge.v) * Math.abs(bend)
      return point(impact.u + (u - impact.u) * t, impact.v + (v - impact.v) * t)
    }))
  rings.push(perimeter)

  const facets = [], edges = new Map()
  function facet(vertices) {
    const us = vertices.map(p => p.u), vs = vertices.map(p => p.v)
    const left = Math.min(...us), top = Math.min(...vs)
    const width = Math.max(...us) - left, height = Math.max(...vs) - top
    const u = us.reduce((a, b) => a + b) / us.length, v = vs.reduce((a, b) => a + b) / vs.length
    const angle = Math.atan2((v - impact.v) * from.h, (u - impact.u) * from.w) + (random() - .5) * .64
    const reach = Math.min(91, from.w * .39) * (.55 + random() * .65)
    const piece = { vertices, left, top, width, height, u, v, dx: Math.cos(angle) * reach, dy: Math.sin(angle) * reach,
      spin: (random() - .5) * 1.82, lag: random() * .075, facetLight: random() }
    facets.push(piece)
    vertices.forEach((a, i) => {
      let b = vertices[(i + 1) % vertices.length]
      const key = Math.min(a.id, b.id) + ':' + Math.max(a.id, b.id)
      if (edges.has(key) || a.u === b.u && (a.u === 0 || a.u === 1) || a.v === b.v && (a.v === 0 || a.v === 1)) return
      if (b.distance < a.distance) [a, b] = [b, a]
      edges.set(key, { a, b })
    })
  }
  rings.forEach((ring, j) => ring.forEach((p, i) => {
    const n = (i + 1) % ring.length
    if (j === 0) { facet([origin, p, ring[n]]); return }
    const inner = rings[j - 1]
    if (random() < .27) { facet([inner[i], p, ring[n]]); facet([inner[i], ring[n], inner[n]]) }
    else facet([inner[i], p, ring[n], inner[n]])
  }))

  // Bake both cut surfaces in one atlas. Each moving shard needs only one image draw.
  const maxWidth = Math.max(from.w, to.w), maxHeight = Math.max(from.h, to.h)
  const atlasWidth = Math.ceil(Math.max(512, maxWidth * dpr * 2))
  let x = 1, y = 1, rowHeight = 0
  for (const f of facets) {
    f.sw = Math.max(2, Math.ceil(f.width * maxWidth * dpr))
    f.sh = Math.max(2, Math.ceil(f.height * maxHeight * dpr))
    if (x + f.sw + 1 > atlasWidth) { x = 1; y += rowHeight + 2; rowHeight = 0 }
    f.sx = x; f.sy = y; x += f.sw + 2; rowHeight = Math.max(rowHeight, f.sh)
  }
  const atlas = document.createElement('canvas')
  atlas.width = atlasWidth * 2; atlas.height = y + rowHeight + 1
  const paint = atlas.getContext('2d')
  if (!paint) return null
  for (const f of facets) {
    for (const [index, image] of [portrait, cover].entries()) {
      paint.save()
      paint.translate(index * atlasWidth + f.sx, f.sy)
      paint.beginPath()
      f.vertices.forEach((p, i) => {
        const vx = (p.u - f.left) * f.sw / f.width, vy = (p.v - f.top) * f.sh / f.height
        if (i) paint.lineTo(vx, vy); else paint.moveTo(vx, vy)
      })
      paint.closePath()
      paint.clip()
      const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height
      paint.drawImage(image, f.left * iw, f.top * ih, f.width * iw, f.height * ih, 0, 0, f.sw, f.sh)
      if (f.facetLight > .81) { paint.fillStyle = '#fff0c813'; paint.fillRect(0, 0, f.sw, f.sh) }
      paint.strokeStyle = f.facetLight > .43 ? '#fff1c7e6' : '#776b66cc'
      paint.lineWidth = dpr * 1.35
      paint.stroke()
      paint.restore()
    }
  }
  const radius = Math.max(...perimeter.map(p => p.distance))
  return { facets, edges: [...edges.values()], atlas, atlasWidth, radius }
}

const CHAPTER_CRACK_DURATION = 180
const CHAPTER_LEVEL_DURATION = 350

function paintChapterGlass(context, glass, from, to, cover, elapsed) {
  const clamp = t => Math.max(0, Math.min(1, t))
  const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t) }
  if (elapsed <= CHAPTER_CRACK_DURATION) {
    // The closest hairline opens first. A dark edge keeps it visible on the pale costume.
    context.beginPath()
    for (const { a, b } of glass.edges) {
      const growth = clamp((elapsed / 165 - .73 * a.distance / glass.radius) / .27)
      if (!growth) continue
      context.moveTo(from.x + from.w * a.u, from.y + from.h * a.v)
      context.lineTo(from.x + from.w * (a.u + (b.u - a.u) * growth), from.y + from.h * (a.v + (b.v - a.v) * growth))
    }
    context.strokeStyle = '#302824b5'; context.lineWidth = 2; context.stroke()
    context.strokeStyle = '#fff1cdda'; context.lineWidth = .85; context.stroke()
    return
  }
  const time = clamp((elapsed - 175) / 700)
  const frameBlend = smooth((elapsed - 800) / 92)
  if (frameBlend) {
    context.globalAlpha = Math.min(1, frameBlend * 2)
    context.drawImage(cover, to.x, to.y, to.w, to.h)
    context.globalAlpha = 1
  }
  for (const f of glass.facets) {
    const t = clamp((time - f.lag) / (1 - f.lag))
    const kick = 1 - (1 - clamp(t / .43)) ** 2
    const gather = smooth((t - .33) / .67)
    const spread = kick * (1 - gather)
    const flip = smooth((t - .32) / .34)
    const x0 = from.x + from.w * f.u, y0 = from.y + from.h * f.v
    const x1 = to.x + to.w * f.u, y1 = to.y + to.h * f.v
    const width = (from.w + (to.w - from.w) * gather) * (1 - .12 * spread)
    const height = (from.h + (to.h - from.h) * gather) * (1 - .12 * spread)
    // The surface changes on the thin edge of the turning glass.
    const face = flip < .5 ? 0 : glass.atlasWidth
    context.save()
    context.globalAlpha = 1 - frameBlend
    context.translate(x0 + (x1 - x0) * gather + f.dx * spread, y0 + (y1 - y0) * gather + f.dy * spread)
    context.rotate(f.spin * spread)
    context.scale(.14 + .86 * Math.abs(Math.cos(Math.PI * flip)), 1)
    context.drawImage(glass.atlas, face + f.sx, f.sy, f.sw, f.sh,
      (f.left - f.u) * width, (f.top - f.v) * height, f.width * width, f.height * height)
    context.restore()
  }
}

// Sample in layout coordinates so body perspective does not change the texture's proportions.
function chapterBox(node, frame) {
  let x = 0, y = 0
  for (let element = node; element && element !== frame; element = element.offsetParent) {
    const parent = element.offsetParent
    x += element.offsetLeft + (parent?.clientLeft || 0)
    y += element.offsetTop + (parent?.clientTop || 0)
  }
  return { x, y, w: node.offsetWidth, h: node.offsetHeight }
}

function chapterSurfaceMatrix(body, face, frame, from) {
  const aroundOrigin = element => {
    const box = chapterBox(element, frame)
    const style = getComputedStyle(element)
    const [ox, oy, oz = 0] = style.transformOrigin.split(' ').map(parseFloat)
    const x = from.x + box.x + ox, y = from.y + box.y + oy
    return new DOMMatrixReadOnly().translate(x, y, oz)
      .multiply(new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform))
      .translate(-x, -y, -oz)
  }
  return aroundOrigin(body).multiply(aroundOrigin(face))
}

function chapterStrike(matrix, x, y) {
  // Undo the perspective division on the front plane, where z is 0 before projection.
  const a = matrix.m11 - x * matrix.m14, b = matrix.m21 - x * matrix.m24
  const c = matrix.m12 - y * matrix.m14, d = matrix.m22 - y * matrix.m24
  const e = x * matrix.m44 - matrix.m41, f = y * matrix.m44 - matrix.m42
  const determinant = a * d - b * c
  return determinant ? [(e * d - b * f) / determinant, (a * f - e * c) / determinant] : [x, y]
}

function holdChapterCard(portrait, layers) {
  const saved = layers.filter(([node]) => node).map(([node, properties]) => {
    const computed = getComputedStyle(node)
    return [node, [...properties, 'transition'].map(name => ({
      name, value: node.style.getPropertyValue(name), priority: node.style.getPropertyPriority(name),
      held: name === 'transition' ? 'none' : computed.getPropertyValue(name),
    }))]
  })
  for (const [node, properties] of saved) {
    for (const { name, held } of properties) node.style.setProperty(name, held, 'important')
  }
  portrait.setAttribute('data-glass-cracking', '')
  let holding = true
  return () => {
    if (!holding) return
    holding = false
    portrait.removeAttribute('data-glass-cracking')
    for (const [node, properties] of saved) {
      for (const { name, value, priority } of properties) node.style.setProperty(name, value, priority)
    }
  }
}

function paintChapterName(paint, caption, frame) {
  const type = getComputedStyle(caption)
  const box = chapterBox(caption, frame)
  if (type.display === 'none' || !box.w || !box.h) return
  const content = caption.textContent
  const size = parseFloat(type.fontSize)
  const line = parseFloat(type.lineHeight) || size * 1.2
  paint.save()
  const rule = type.backgroundImage.match(/rgba?\([^)]+\)/g)?.[1]
  if (rule) {
    const left = box.x + box.w * .175, width = box.w * .65
    const tint = paint.createLinearGradient(left, 0, left + width, 0)
    tint.addColorStop(0, 'transparent'); tint.addColorStop(.38, rule)
    tint.addColorStop(.62, rule); tint.addColorStop(1, 'transparent')
    paint.fillStyle = tint
    paint.fillRect(left, box.y, width, 1)
  }
  paint.font = `${type.fontStyle} ${type.fontWeight} ${type.fontSize} ${type.fontFamily}`
  if ('letterSpacing' in paint && type.letterSpacing !== 'normal') paint.letterSpacing = type.letterSpacing
  const metrics = paint.measureText(content)
  const baseline = box.y + parseFloat(type.paddingTop) +
    (line + (metrics.fontBoundingBoxAscent ?? size) - (metrics.fontBoundingBoxDescent ?? 0)) / 2
  const centered = type.textAlign === 'center'
  const x = box.x + (centered ? box.w / 2 : 0)
  paint.textAlign = centered ? 'center' : 'left'
  paint.fillStyle = type.color
  const shadows = [...type.textShadow.matchAll(/([\w-]+\([^)]*\)) (-?[\d.]+)px (-?[\d.]+)px ([\d.]+)px/g)].reverse()
  const scale = paint.getTransform().a
  for (const [, color, dx, dy, blur] of shadows) {
    paint.shadowColor = color
    paint.shadowOffsetX = Number(dx) * scale
    paint.shadowOffsetY = Number(dy) * scale
    paint.shadowBlur = Number(blur) * scale
    paint.fillText(content, x, baseline)
  }
  paint.shadowColor = 'transparent'
  paint.fillText(content, x, baseline)
  paint.restore()
}

function paintChapterReflection(paint, reflection, { w, h }) {
  const style = getComputedStyle(reflection)
  const x = w * (parseFloat(style.getPropertyValue('--ef-card-glint-x')) || 50) / 100
  const y = h * (parseFloat(style.getPropertyValue('--ef-card-glint-y')) || 50) / 100
  const rx = Math.SQRT2 * Math.max(x, w - x), ry = Math.SQRT2 * Math.max(y, h - y)
  paint.save()
  paint.globalAlpha = Number(style.opacity)
  paint.save()
  paint.translate(x, y)
  paint.scale(rx, ry)
  const light = paint.createRadialGradient(0, 0, 0, 0, 0, 1)
  light.addColorStop(0, '#ffe5ae22')
  light.addColorStop(.62, 'transparent')
  paint.fillStyle = light
  paint.fillRect(-x / rx, -y / ry, w / rx, h / ry)
  paint.restore()
  const line = parseFloat(style.borderTopWidth)
  if (line) {
    paint.strokeStyle = style.borderTopColor
    paint.lineWidth = line
    paint.strokeRect(line / 2, line / 2, w - line, h - line)
  }
  paint.restore()
}

// Inlined by the client build alongside the other local artwork renderers.
function ChapterArtwork({ chapter, outgoing, language, stage, onStage, onCoverError }) {
  const meta = META[chapter]
  const role = meta[language === 'zh' ? 'roleZh' : 'roleEn']
  const chapterName = meta[language]
  const action = language === 'zh' ? '展开专辑' : 'Open album'
  const card = useRef(null)
  const canvas = useRef(null)
  const album = useRef(null)
  const art = useRef(null)
  const glassCleanup = useRef(null)
  const landing = useRef(null)
  const alive = useRef(false)
  const [idleMissing, setIdleMissing] = useState(false)
  const [colorMissing, setColorMissing] = useState(false)
  const [coverMissing, setCoverMissing] = useState(false)
  const [swap, setSwap] = useState(outgoing && !reduced() ? 'waiting' : null)
  const ready = (node) => node && node.complete && node.naturalWidth > 0

  useLayoutEffect(() => {
    if (!outgoing || reduced()) { setSwap(null); return }
    let cancelled = false
    let settle
    const isAlbum = stage === 'album'
    const images = isAlbum
      ? [...album.current.querySelectorAll('.ef-cover')]
      : [...card.current.querySelectorAll('.ef-card-current :is(.ef-card-idle, .ef-card-color)')]
    Promise.allSettled(images.map(image => image.decode())).then(() => {
      if (cancelled) return
      if (reduced() || !images.some(ready)) { setSwap(null); return }
      setSwap(isAlbum ? 'cover' : 'portrait')
      settle = setTimeout(() => setSwap(null), isAlbum ? 250 : 360)
    })
    return () => { cancelled = true; clearTimeout(settle) }
  }, [outgoing, chapter, stage])

  useLayoutEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      cancelAnimationFrame(art.current)
      glassCleanup.current?.()
    }
  }, [])

  useLayoutEffect(() => {
    if (stage !== 'transforming') {
      cancelAnimationFrame(art.current)
      glassCleanup.current?.()
      glassCleanup.current = null
    }
    if (stage === 'album' && landing.current && !reduced() && album.current.animate) {
      // The compact chapter selector moves below the cover when the programme opens.
      const before = landing.current
      const after = album.current.getBoundingClientRect()
      const dx = before.left + before.width / 2 - after.left - after.width / 2
      const dy = before.top + before.height / 2 - after.top - after.height / 2
      const move = album.current.animate([
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + before.width / after.width + ')' },
        { transform: 'none' },
      ], { duration: 310, easing: 'cubic-bezier(.22,.72,.24,1)' })
      landing.current = null
      return () => move.cancel()
    }
    if (stage === 'card') landing.current = null
  }, [stage])

  function tilt(event) {
    if (stage !== 'card' || event.pointerType !== 'mouse' || reduced()) return
    const target = event.currentTarget
    const box = target.querySelector('.ef-card-frame').getBoundingClientRect()
    if (!box.width || !box.height) return
    const unit = (pixel, lo, span) => Math.max(-1, Math.min(1, 2 * (pixel - lo) / span - 1))
    const x = unit(event.clientX, box.left, box.width)
    const y = unit(event.clientY, box.top, box.height)
    target.style.setProperty('--ef-card-yaw', (x * 13).toFixed(2) + 'deg')
    target.style.setProperty('--ef-card-pitch', (-y * 8).toFixed(2) + 'deg')
    target.style.setProperty('--ef-card-glint-x', (50 + x * 32).toFixed(1) + '%')
    target.style.setProperty('--ef-card-glint-y', (50 + y * 30).toFixed(1) + '%')
  }

  function level(event) {
    event.currentTarget.style.removeProperty('--ef-card-yaw')
    event.currentTarget.style.removeProperty('--ef-card-pitch')
    event.currentTarget.style.removeProperty('--ef-card-glint-x')
    event.currentTarget.style.removeProperty('--ef-card-glint-y')
  }

  function openAlbum(event) {
    if (stage !== 'card' || !alive.current || glassCleanup.current) return
    const canvasElement = canvas.current
    const cover = album.current.querySelector('.ef-cover')
    const portrait = card.current
    const plane = portrait.querySelector('.ef-card-current')
    const frameElement = portrait.querySelector('.ef-card-frame')
    const body = plane.querySelector('.ef-card-body')
    const face = body.querySelector('.ef-card-face')
    const idle = face.querySelector('.ef-card-idle')
    const color = face.querySelector('.ef-card-color')
    const reflection = face.querySelector('.ef-card-reflection')
    const emblems = [...body.querySelectorAll('.ef-card-emblem')]
    const caption = body.querySelector('.ef-card-nameplate')
    const context = !reduced() && canvasElement.getContext('2d')
    if (!context || !canvasElement.animate || !ready(cover) || !(ready(idle) || ready(color)) || Number(getComputedStyle(plane).opacity) < .85) {
      onStage('album')
      return
    }

    const frame = canvasElement.getBoundingClientRect()
    if (!frame.width || !frame.height) { onStage('album'); return }
    const measure = (node) => {
      const box = node.getBoundingClientRect()
      return { x: box.left - frame.left, y: box.top - frame.top, w: box.width, h: box.height }
    }
    const from = measure(frameElement)
    const to = measure(album.current)
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75)
    if (!from.w || !from.h) { onStage('album'); return }

    // Bake the hovered artwork and relief as a texture in the card's original layout box.
    const sample = document.createElement('canvas')
    sample.width = Math.max(1, Math.round(from.w * dpr))
    sample.height = Math.max(1, Math.round(from.h * dpr))
    const paint = sample.getContext('2d')
    if (!paint) { onStage('album'); return }
    paint.scale(sample.width / from.w, sample.height / from.h)
    paint.fillStyle = getComputedStyle(face).backgroundColor
    paint.fillRect(0, 0, from.w, from.h)
    const paintImage = image => {
      if (!ready(image)) return
      const style = getComputedStyle(image)
      const box = chapterBox(image, frameElement)
      if (!box.w || !box.h || Number(style.opacity) === 0) return
      const offset = style.transform === 'none' ? null : new DOMMatrixReadOnly(style.transform)
      paint.save()
      paint.globalAlpha = Number(style.opacity)
      paint.filter = style.filter
      paint.drawImage(image, box.x + (offset?.m41 || 0), box.y + (offset?.m42 || 0), box.w, box.h)
      paint.restore()
    }
    paintImage(idle)
    paintImage(color)
    paintChapterReflection(paint, reflection, from)
    emblems.forEach(paintImage)
    paintChapterName(paint, caption, frameElement)

    canvasElement.width = Math.round(frame.width * dpr)
    canvasElement.height = Math.round(frame.height * dpr)
    context.setTransform(dpr, 0, 0, dpr, 0, 0)

    const projection = chapterSurfaceMatrix(body, face, frameElement, from)
    const [hitX, hitY] = chapterStrike(projection, event.clientX - frame.left, event.clientY - frame.top)
    const strike = (point, edge, size) => Math.max(.13, Math.min(.87, (point - edge) / size))
    const impact = event.detail > 0
      ? { u: strike(hitX, from.x, from.w), v: strike(hitY, from.y, from.h) }
      : { u: .46, v: .43 }
    const glass = prepareChapterGlass(from, to, sample, cover, impact, dpr)
    if (!glass) { onStage('album'); return }

    const deck = canvasElement.parentElement
    deck.style.setProperty('--ef-drawer-from-height', deck.offsetHeight + 'px')
    const releaseCard = holdChapterCard(portrait, [
      [plane, ['opacity', 'translate']], [body, ['transform']], [color, ['opacity']],
      [reflection, ['opacity', 'background-image']], [caption, ['color', 'text-shadow']],
      ...emblems.map(image => [image, ['opacity', 'transform', 'filter']]),
    ])
    // Keep the screen-space cracks on the live 3D face, then straighten the moving fragments.
    canvasElement.style.transformOrigin = '0 0'
    const view = projection.toString()
    const turn = canvasElement.animate([
      { transform: view },
      { offset: CHAPTER_CRACK_DURATION / CHAPTER_LEVEL_DURATION, transform: view, easing: 'ease-in-out' },
      { transform: 'none' },
    ], { duration: CHAPTER_LEVEL_DURATION, fill: 'both' })
    turn.pause()
    turn.currentTime = 0
    glassCleanup.current = () => {
      releaseCard()
      turn.cancel()
      canvasElement.style.removeProperty('transform-origin')
      deck.style.removeProperty('--ef-drawer-from-height')
    }
    const start = performance.now()
    function draw(now) {
      if (!alive.current) return
      const resized = Math.abs(canvasElement.clientWidth - frame.width) > 1 || Math.abs(canvasElement.clientHeight - frame.height) > 1
      const elapsed = now - start
      context.clearRect(0, 0, frame.width, frame.height)
      if (resized || reduced() || elapsed >= 900) {
        if (!resized && !reduced()) landing.current = album.current.getBoundingClientRect()
        onStage('album')
        return
      }
      if (elapsed > CHAPTER_CRACK_DURATION) releaseCard()
      if (turn.currentTime < CHAPTER_LEVEL_DURATION) turn.currentTime = Math.min(elapsed, CHAPTER_LEVEL_DURATION)
      paintChapterGlass(context, glass, from, to, cover, elapsed)
      art.current = requestAnimationFrame(draw)
    }
    onStage('transforming')
    draw(start)
  }

  const brokenImage = e => { e.currentTarget.hidden = true }
  const artImage = (className, path, onError) => h('img', {
    className, src: media(path), alt: '', draggable: false, onError,
  })
  function face(item, previous) {
    const className = 'ef-card-plane ' + (previous ? 'ef-card-prior' : 'ef-card-current')
    return h('span', { className, 'aria-hidden': previous || undefined },
      h('span', { className: 'ef-card-body' },
        h('span', { className: 'ef-card-back', 'aria-hidden': true }),
        ['left', 'right', 'top', 'bottom'].map(side => h('span', {
          key: side, className: 'ef-card-side ef-card-side--' + side, 'aria-hidden': true,
        })),
        h('span', { className: 'ef-card-face' },
          (previous || !idleMissing) && artImage('ef-card-idle', item.idle, previous ? brokenImage : () => setIdleMissing(true)),
          (previous || !colorMissing) && artImage('ef-card-color', item.card, previous ? brokenImage : () => setColorMissing(true)),
          !previous && idleMissing && colorMissing && h('span', { className: 'ef-card-fallback' }, role),
          h('span', { className: 'ef-card-reflection', 'aria-hidden': true }),
        ),
        h('span', { className: 'ef-card-inscription' },
          h('span', { className: 'ef-card-emblem-seat' },
            artImage('ef-card-emblem ef-card-emblem-idle', item.emblemIdle, brokenImage),
            artImage('ef-card-emblem ef-card-emblem-lit', item.emblem, brokenImage),
          ),
          h('strong', { className: 'ef-card-nameplate', lang: language }, item[language]),
        ),
      ),
    )
  }
  const previous = swap && outgoing && META[outgoing]
  const displayed = previous && swap === 'waiting' ? outgoing : chapter
  return h('div', {
    className: 'ef-deck', 'data-swap': previous ? swap : undefined, 'data-displayed-chapter': displayed,
    'data-art-error': idleMissing || colorMissing || coverMissing ? '' : undefined,
    style: {
      '--ef-drawer-back-art': 'url("' + media(META[displayed].idle) + '")',
      '--ef-card-direction': ORDER.indexOf(chapter) < ORDER.indexOf(outgoing) ? -1 : 1,
    },
  },
    h('button', {
      ref: card, type: 'button', className: 'ef-drawer-card',
      'aria-label': role + ' · ' + chapterName + ' · ' + action,
      'aria-disabled': stage !== 'card', tabIndex: stage === 'album' ? -1 : 0,
      onPointerMove: tilt, onPointerLeave: level, onBlur: level, onClick: openAlbum,
    },
      h('span', { className: 'ef-card-frame' },
        face(meta, false),
        previous && stage === 'card' && face(previous, true),
      ),
    ),
    h('div', { className: 'ef-sleeve', ref: album, 'aria-hidden': stage !== 'album' },
      previous && stage === 'album' && artImage('ef-cover-prior', previous.cover, brokenImage),
      !coverMissing && h('img', { className: 'ef-cover', 'data-chapter': chapter,
        src: media(meta.cover), alt: chapterName, onError: () => { setCoverMissing(true); onCoverError() } }),
      coverMissing && h('strong', { className: 'ef-album-fallback' }, chapterName),
      previous && swap === 'cover' && !coverMissing && [0, 1, 2].map(i =>
        h('img', { key: i, className: 'ef-band', 'data-band': i, src: media(meta.cover), alt: '', draggable: false })),
    ),
    h('canvas', { ref: canvas, className: 'ef-drawer-shards', 'aria-hidden': 'true' }),
  )
}
