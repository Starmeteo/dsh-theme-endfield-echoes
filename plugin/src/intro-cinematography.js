// The camera looks into the original 2560 × 1440 stage. Its zoom multiplies
// the renderer's contain scale. A spot's translation is in stage pixels and
// its rotation is in degrees around that person's face anchor.
const introShots = {
  life:    { start: 840,  attention: 1610, end: 1840, entrance: [370, 32], scale: 1.18, roll: 5, lift: 7, tilt: 1.6 },
  mortals: { start: 1950, attention: 2580, end: 2810, entrance: [-160, 26], scale: 1.10, roll: -3, lift: 6, tilt: -1.3 },
  nature:  { start: 2720, attention: 3170, end: 3550, entrance: [140, -22], scale: 1.08, roll: 3, lift: 4.5, tilt: 1.1 },
  engine:  { start: 3370, attention: 3890, end: 4210, entrance: [-170, 32], scale: 1.06, roll: -2, lift: 3.5, tilt: -0.9 },
}

const introLanding = { start: 3980, contact: 4750, still: 5000, fade: 5350, select: 5720 }

function introEase(value, start, end) {
  const t = Math.min(1, Math.max(0, (value - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

function introBlend(from, to, amount) {
  return from + (to - from) * amount
}

// Milliseconds from the start of this scene. Seeking, resizing or asking for
// the last frame does not depend on a preceding call or an animation clock.
function planIntroFrame(time, width, height, cast) {
  const t = Math.min(introLanding.select, Math.max(0, time || 0))
  const viewportWidth = Math.max(1, width)
  const viewportHeight = Math.max(1, height)
  const fit = Math.min(viewportWidth / 2560, viewportHeight / 1440)
  const landscape = introEase(viewportWidth / viewportHeight, 0.72, 1.62)
  const ensemble = { x: 1280, y: 720, zoom: 1, roll: 0 }
  const castMembers = cast.cast
  const perlica = castMembers.self
  const [faceX, faceY] = perlica.focus
  // Frame the eyes just above centre. On a portrait screen the width of the
  // shoulders limits the lens before the much taller viewport does.
  const cropWidth = introBlend(294, 462, landscape)
  const cropHeight = Math.max(285, Math.min(390, perlica.bounds[3] * 0.32))
  const closeZoom = Math.min(viewportWidth / (fit * cropWidth), viewportHeight / (fit * cropHeight))
  const camera = { x: faceX, y: faceY + 54, zoom: closeZoom, roll: 0 }

  function moveTo(x, y, zoom, roll, start, end) {
    const weight = introEase(t, start, end)
    if (weight === 0) return
    if (weight === 1) {
      Object.assign(camera, { x, y, zoom, roll })
      return
    }
    camera.x = introBlend(camera.x, x, weight)
    camera.y = introBlend(camera.y, y, weight)
    // Geometric zoom keeps equal lens ratios moving at equal perceived speed.
    camera.zoom *= Math.pow(zoom / camera.zoom, weight)
    camera.roll = introBlend(camera.roll, roll, weight)
  }

  const [lifeX, lifeY] = castMembers.life.focus
  const [mortalsX, mortalsY] = castMembers.mortals.focus
  const [natureX, natureY] = castMembers.nature.focus
  const [engineX, engineY] = castMembers.engine.focus
  // First follow Chen's entrance. The next three shots pull progressively
  // wider, so their focus can cross the stage without three full-width pans.
  moveTo(lifeX - 48, lifeY + 80, closeZoom * 0.76, -6.5, introShots.life.start, introShots.life.end)
  moveTo(mortalsX + 135, mortalsY + 134, introBlend(2.65, 2.15, landscape), 4.6, introShots.mortals.start, introShots.mortals.end)
  moveTo(natureX - 165, natureY + 90, introBlend(2.05, 1.64, landscape), -3.1, introShots.nature.start, introShots.nature.end)
  moveTo(engineX + 322, engineY + 165, introBlend(1.47, 1.31, landscape), 1.5, introShots.engine.start, introShots.engine.end)
  moveTo(ensemble.x, ensemble.y, 1, 0, introLanding.start, introLanding.still)

  const lift = introEase(t, 260, 805) * (1 - introEase(t, 1060, 1860))
  const settle = introEase(t, 4460, introLanding.contact) - introEase(t, introLanding.contact, introLanding.still)
  const spots = {}
  for (const name of cast.order) {
    const pose = { opacity: 1, x: 0, y: 8 * settle, scale: 1, roll: 0, faceLift: 0 }
    spots[name] = pose
    const shot = introShots[name]
    if (!shot) {
      if (lift > 0) { pose.roll = -2.4 * lift; pose.faceLift = 9 * lift }
      continue
    }
    if (t < shot.end) {
      const entrance = 1 - introEase(t, shot.start, shot.end)
      pose.opacity = introEase(t, shot.start, shot.end - 180)
      pose.x = shot.entrance[0] * entrance
      pose.y += shot.entrance[1] * entrance
      pose.scale = introBlend(1, shot.scale, entrance)
      pose.roll = shot.roll * entrance
    }
    // Each player lifts into their light, then lets the next face take it.
    const beat = shot.attention
    const gesture = introEase(t, beat - 95, beat + 85) * (1 - introEase(t, beat + 105, beat + 370))
    pose.faceLift = shot.lift * gesture
    pose.roll += shot.tilt * gesture
  }

  const ready = t >= introLanding.select
  let cue = 'self'
  if (ready) cue = 'select'
  else if (t >= introShots.engine.end) cue = 'ensemble'
  else if (t >= introShots.engine.attention) cue = 'engine'
  else if (t >= introShots.nature.attention) cue = 'nature'
  else if (t >= introShots.mortals.attention) cue = 'mortals'
  else if (t >= introShots.life.attention) cue = 'life'
  return { camera, spots, tint: introEase(t, introLanding.fade, introLanding.select), cue, ready }
}
