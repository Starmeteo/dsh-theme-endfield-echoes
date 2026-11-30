const INTRO_ENTRY_WAVE = `
  <div class="ef-video-entry" aria-hidden="true">
    <svg class="ef-video-entry-signal" viewBox="0 0 640 42" preserveAspectRatio="none">
      <path d="M0 21H252L272 18 288 24 303 12 316 32 328 4 342 28 357 16 373 22 390 21H640" />
    </svg>
  </div>`

function createVideoStageEffects(canvas, targets, paintScene) {
  const { width, height } = targets
  const ctx = canvas.getContext('2d')
  // Coordinates refer to the official shot, including its encoded matte.
  const orbits = [
    { x: 484, y: 755, rx: 68, ry: 61, tilt: -.44, phase: .28, rate: .34 },
    { x: 599, y: 524, rx: 49, ry: 35, tilt: -.24, phase: 1.7, rate: -.28 },
    { x: 1224, y: 735, rx: 109, ry: 180, tilt: -.37, phase: .78, rate: .22 },
    { x: 1120, y: 347, rx: 254, ry: 83, tilt: -.32, phase: 3.2, rate: -.17 },
  ]
  let active = false
  let frameId = 0
  let origin = 0
  let previousFrame = -Infinity
  let focus = null
  let focusAt = 0

  function resize(displayWidth) {
    if (!ctx) return
    const scale = Math.min(1, Math.max(0.1, displayWidth / width), 1260 / width)
    const pixels = Math.round(width * scale)
    if (canvas.width === pixels && canvas.height === Math.round(height * scale)) return
    canvas.width = pixels
    canvas.height = Math.round(height * scale)
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
  }

  function drawOrbit(orbit, elapsed, gain) {
    const angle = orbit.phase + elapsed * orbit.rate
    const tail = orbit.rate > 0 ? angle - .54 : angle + .54
    const cosine = Math.cos(orbit.tilt), sine = Math.sin(orbit.tilt)
    const x = orbit.rx * Math.cos(angle), y = orbit.ry * Math.sin(angle)
    const dotX = orbit.x + x * cosine - y * sine
    const dotY = orbit.y + x * sine + y * cosine
    ctx.beginPath()
    ctx.ellipse(orbit.x, orbit.y, orbit.rx, orbit.ry, orbit.tilt, tail, angle, orbit.rate < 0)
    ctx.strokeStyle = `rgba(192,125,28,${.50 * gain})`
    ctx.lineWidth = 2.2
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(dotX, dotY, 3.8, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(214,146,44,${.82 * gain})`
    ctx.fill()
  }

  function drawReflectionRibbon(elapsed, gain) {
    const phase = (elapsed + .26) % 5.4
    if (phase > 2.25) return
    const travel = phase / 2.25
    const envelope = Math.sin(travel * Math.PI) ** 1.65 * gain
    const center = -360 + travel * (width + 760)
    const shine = ctx.createLinearGradient(center - 420, 0, center + 380, 0)
    shine.addColorStop(0, '#a3aeed00')
    shine.addColorStop(.43, `rgba(161,172,224,${.48 * envelope})`)
    shine.addColorStop(.62, `rgba(249,233,201,${.75 * envelope})`)
    shine.addColorStop(1, '#f9e9c900')
    ctx.beginPath()
    const left = Math.max(0, center - 420)
    const right = Math.min(width, center + 380)
    for (let x = left; x <= right; x += 9) {
      const y = 914 - .116 * x + Math.sin(x * .0043 - phase * 2) * 26
      const lift = 3 + 12 * Math.sin(x * .052 + phase * 7) ** 2 + 8 * Math.sin(x * .011 - phase * 2) ** 2
      ctx.moveTo(x, y - lift)
      ctx.lineTo(x, y + lift * .48)
    }
    ctx.strokeStyle = shine
    ctx.lineWidth = 1.6
    ctx.stroke()
  }

  function drawFocus(seconds) {
    if (!focus) return
    const [x, y] = focus.focus
    const [tagX] = focus.tag
    const t = Math.min(1, seconds / .33)
    const leadX = x + (x > width / 2 ? 68 : -68)
    const railEnd = 928
    ctx.beginPath()
    ctx.moveTo(x, y + 26)
    ctx.bezierCurveTo(leadX, y + 53, tagX, railEnd - 89, tagX, railEnd)
    ctx.setLineDash([470 * t, 870])
    ctx.strokeStyle = `rgba(150,86,12,${.75 * Math.min(1, t * 3)})`
    ctx.lineWidth = 2.4
    ctx.stroke()
    ctx.setLineDash([])
    const pulse = Math.max(0, 1 - seconds / .46)
    if (pulse) {
      ctx.beginPath()
      ctx.ellipse(x, y + 20, 65 + (1 - pulse) * 52, 23 + (1 - pulse) * 19, -.22, 0, Math.PI * 2)
      ctx.strokeStyle = `rgba(190,123,30,${pulse * .66})`
      ctx.lineWidth = 2.2
      ctx.stroke()
    }
  }

  function paint(now) {
    if (!active) return
    if (now - previousFrame >= 31) {
      previousFrame = now
      const elapsed = (now - origin) / 1000
      const gain = Math.min(1, elapsed / .72)
      paintScene(elapsed)
      ctx.clearRect(0, 0, width, height)
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 132, width, 815)
      ctx.clip()
      for (const orbit of orbits) drawOrbit(orbit, elapsed, gain * (focus ? .44 : 1))
      // A wide patch of refracted light crosses the upper rig behind the cast.
      const beamX = width * (.48 + Math.sin(elapsed * .31 - .85) * .44)
      ctx.save()
      ctx.translate(beamX, 267)
      ctx.rotate(-.37)
      ctx.scale(1, .58)
      const beam = ctx.createRadialGradient(0, 0, 6, 0, 0, 382)
      beam.addColorStop(0, `rgba(255,230,164,${(focus ? .13 : .25) * gain})`)
      beam.addColorStop(.44, `rgba(225,207,174,${.09 * gain})`)
      beam.addColorStop(1, 'rgba(179,190,228,0)')
      ctx.fillStyle = beam
      ctx.fillRect(-382, -382, 764, 764)
      ctx.restore()
      // Stage light drifts slowly against the faster travelling track nodes.
      const driftX = width * (.47 + Math.sin(elapsed * .62) * .27)
      const glow = ctx.createRadialGradient(driftX, 830, 0, driftX, 830, 295)
      glow.addColorStop(0, `rgba(224,168,69,${.13 * gain})`)
      glow.addColorStop(1, 'rgba(224,168,69,0)')
      ctx.fillStyle = glow
      ctx.fillRect(driftX - 298, 528, 596, 419)
      drawReflectionRibbon(elapsed, focus ? .52 : 1)
      drawFocus(Math.max(0, (now - focusAt) / 1000))
      ctx.restore()
    }
    frameId = requestAnimationFrame(paint)
  }

  function start(elapsed = 0) {
    if (active || !ctx) return
    active = true
    origin = performance.now() - elapsed * 1000
    previousFrame = -Infinity
    paint(performance.now())
  }

  function stop(hold = false) {
    active = false
    cancelAnimationFrame(frameId)
    if (!hold) ctx?.clearRect(0, 0, width, height)
  }

  function spotlight(key) {
    focus = key ? targets.cast[key] : null
    focusAt = performance.now()
  }

  return { resize, start, stop, spotlight }
}
