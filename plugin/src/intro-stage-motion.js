function createVideoStageMotion(canvas, lightCanvas, targets) {
  const { width, height, cast, order } = targets
  const context = canvas.getContext('2d')
  const lightContext = lightCanvas.getContext('2d')
  const detail = [
    // Source coordinates for small areas of loose fabric and free hair ends.
    // The centres of the heads, torso and the contact points stay in the still.
    { x: 376, y: 721, rx: 18, ry: 20, dx: 2.8, dy: -1.8, period: 7, offset: 2.4 },
    { x: 465, y: 851, rx: 65, ry: 25, dx: 4.8, dy: 2.9, period: 8.5, offset: 4.6 },
    { x: 795, y: 686, rx: 62, ry: 41, dx: 5.4, dy: -4.6, period: 7.2, offset: 0.2 },
    { x: 621, y: 769, rx: 26, ry: 46, dx: -2.9, dy: 4.3, period: 7.2, offset: -0.4 },
    { x: 644, y: 865, rx: 34, ry: 40, dx: 3.8, dy: -2.6, period: 8.1, offset: 3.9 },
    { x: 1026, y: 487, rx: 46, ry: 25, dx: 5.8, dy: -3.6, period: 6.7, offset: 0 },
    { x: 869, y: 751, rx: 45, ry: 26, dx: -2.1, dy: -4.5, period: 7.5, offset: 2.3 },
    { x: 1237, y: 602, rx: 27, ry: 17, dx: 2.2, dy: -2.0, period: 8, offset: 5.9 },
    { x: 1299, y: 843, rx: 27, ry: 36, dx: 3.7, dy: -3.2, period: 8, offset: 4.7 },
    { x: 1603, y: 623, rx: 56, ry: 31, dx: 5.1, dy: -5.0, period: 7.6, offset: 6.8 },
    { x: 1878, y: 805, rx: 38, ry: 32, dx: -2.6, dy: 4.6, period: 9.2, offset: 3.3 },
  ]
  const lightScale = .55
  let stencil
  let patches
  let source

  function surface(w, h) {
    const node = document.createElement('canvas')
    node.width = w
    node.height = h
    return node
  }

  function prepare() {
    if (patches || !context || !lightContext || typeof Path2D === 'undefined') return
    canvas.width = width
    canvas.height = height
    lightCanvas.width = Math.round(width * lightScale)
    lightCanvas.height = Math.round(height * lightScale)
    lightContext.setTransform(lightCanvas.width / width, 0, 0, lightCanvas.height / height, 0, 0)
    stencil = surface(lightCanvas.width, lightCanvas.height)
    const mask = stencil.getContext('2d')
    mask.scale(stencil.width / width, stencil.height / height)
    mask.beginPath()
    mask.rect(0, 132, width, 816)
    mask.clip()
    for (const key of order) mask.fill(new Path2D(cast[key].path), 'evenodd')

    patches = detail.map(region => {
      const w = 2 * region.rx
      const h = 2 * region.ry
      const sample = surface(w, h)
      const feather = surface(w, h)
      const edge = feather.getContext('2d')
      edge.scale(w, h)
      const gradient = edge.createRadialGradient(.5, .5, .04, .5, .5, .5)
      gradient.addColorStop(0, '#fff')
      gradient.addColorStop(.49, '#fff')
      gradient.addColorStop(1, '#fff0')
      edge.fillStyle = gradient
      edge.fillRect(0, 0, 1, 1)
      return { ...region, w, h, sample, feather, paint: sample.getContext('2d') }
    })
  }

  function initialize(still) {
    prepare()
    source = still
    return Boolean(patches)
  }

  function drawDetails(elapsed) {
    context.clearRect(0, 0, width, height)
    const lead = Math.min(1, elapsed / .42)
    for (const { x, y, rx, ry, dx, dy, period, offset, w, h, paint, sample, feather } of patches) {
      const phase = ((elapsed + offset) % period + period) % period
      // One gust and a softer settling beat, with a rest before the next pass.
      const push = Math.sin(Math.PI * Math.min(1, phase / 1.48)) ** 2
      const settle = Math.sin(Math.PI * Math.min(1, Math.max(0, phase - 1.48) / .84)) ** 2
      const magnitude = (push - settle * .23) * lead
      if (Math.abs(magnitude) < .025) continue
      const left = x - rx
      const top = y - ry
      paint.globalCompositeOperation = 'copy'
      paint.drawImage(source, left - dx * magnitude, top - dy * magnitude, w, h, 0, 0, w, h)
      paint.globalCompositeOperation = 'destination-in'
      paint.drawImage(feather, 0, 0)
      context.drawImage(sample, left, top)
    }
  }

  function drawLight(elapsed, focus) {
    const lighting = lightContext
    lighting.clearRect(0, 0, width, height)
    lighting.globalCompositeOperation = 'source-over'
    const attention = focus ? .68 : 1
    const carry = Math.min(1, elapsed / .92)
    // Carry the pale exposure from the bottom of the film into the stage.
    // It graduates into copper, then away into the cooler silhouette.
    if (carry < 1) {
      const y = 961 - (1 - (1 - carry) ** 2) * 444
      const trace = lighting.createLinearGradient(width * .43, y - 115, width * .51, y + 85)
      const strength = (1 - carry) * attention
      trace.addColorStop(0, '#d6d3ff00')
      trace.addColorStop(.36, `rgba(214,223,255,${.22 * strength})`)
      trace.addColorStop(.57, `rgba(255,249,228,${.50 * strength})`)
      trace.addColorStop(.72, `rgba(244,196,151,${(.16 + carry * .46) * strength})`)
      trace.addColorStop(1, '#f4c49700')
      lighting.fillStyle = trace
      lighting.fillRect(0, 132, width, 816)
    }
    const cycle = ((elapsed + 2) % 9) / 9
    const beamX = -590 + cycle * 3100
    const intensity = .63 * Math.min(1, elapsed / 1.25) * attention
    const sheet = lighting.createLinearGradient(beamX - 194, 265, beamX + 190, 385)
    sheet.addColorStop(0, 'rgba(108,117,172,0)')
    sheet.addColorStop(.24, `rgba(97,99,155,${.25 * intensity})`)
    sheet.addColorStop(.44, `rgba(188,203,253,${.39 * intensity})`)
    sheet.addColorStop(.51, `rgba(255,244,208,${.64 * intensity})`)
    sheet.addColorStop(.58, `rgba(245,193,155,${.34 * intensity})`)
    sheet.addColorStop(1, 'rgba(163,164,218,0)')
    lighting.fillStyle = sheet
    lighting.fillRect(0, 132, width, 816)
    lighting.globalCompositeOperation = 'destination-in'
    lighting.drawImage(stencil, 0, 0, width, height)
  }

  function paint(elapsed, focus) {
    if (!source || !patches) return
    drawDetails(elapsed)
    drawLight(elapsed, focus)
  }

  function clear() {
    context?.clearRect(0, 0, width, height)
    lightContext?.clearRect(0, 0, width, height)
  }

  return { prepare, initialize, paint, clear }
}
