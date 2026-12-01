// readSignal returns { bins, sampleRate } from Web Audio, or { levels } from
// a source that already supplies normalized, logarithmically spaced bands.
function createComposerSpectrum(canvas, readSignal) {
  const brush = canvas.getContext('2d')
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const radius = 2
  const columnPitch = 6.5
  const rowPitch = 5.6
  let active = false
  let disposed = false
  let timer = 0
  let ranges = []
  let cachedRate = 0
  let cachedBins = 0
  let systemFloor = null
  let systemFrameTime = 0

  function binRanges(columns, length, sampleRate) {
    if (ranges.length === columns && cachedRate === sampleRate && cachedBins === length) return ranges
    cachedRate = sampleRate
    cachedBins = length
    const binWidth = sampleRate / (2 * length)
    const upperHz = Math.min(7200, sampleRate / 2)
    const edge = index => Math.round(50 * (upperHz / 50) ** (index / columns) / binWidth)
    ranges = Array.from({ length: columns }, (_, index) => {
      const start = Math.min(length - 1, Math.max(1, edge(index)))
      const end = Math.min(length, Math.max(start + 1, edge(index + 1)))
      return [start, end]
    })
    return ranges
  }

  function rms(values, start, end, divisor) {
    let power = 0
    for (let index = start; index < end; index++) {
      const level = Math.min(1, Math.max(0, (values[index] || 0) / divisor))
      power += level * level
    }
    return Math.sqrt(power / (end - start))
  }

  function resampleLevel(levels, column, columns) {
    const scale = levels.length / columns
    if (scale >= 1) {
      const start = Math.floor(column * levels.length / columns)
      const end = Math.floor((column + 1) * levels.length / columns)
      return rms(levels, start, end, 1)
    }
    // The Windows helper supplies fixed bands. Interpolate between their
    // centers when the available space can hold a denser row of dots.
    const position = Math.min(levels.length - 1, Math.max(0, (column + .5) * scale - .5))
    const left = Math.floor(position)
    const right = Math.min(left + 1, levels.length - 1)
    return levels[left] + (levels[right] - levels[left]) * (position - left)
  }

  function systemDisplayLevels(levels) {
    const ordered = [...levels].sort((a, b) => a - b)
    const middle = (ordered.length - 1) / 2
    const median = (ordered[Math.floor(middle)] + ordered[Math.ceil(middle)]) / 2
    const targetFloor = Math.max(.12, median - .16)
    const now = performance.now()
    // Allow short peaks through before following a sustained, broad mix.
    if (systemFloor === null) {
      systemFloor = targetFloor
    } else {
      const timeConstant = targetFloor > systemFloor ? 160 : 280
      const progress = 1 - Math.exp(-(now - systemFrameTime) / timeConstant)
      systemFloor += (targetFloor - systemFloor) * progress
    }
    systemFrameTime = now
    const range = Math.max(.55, 1 - systemFloor)
    return levels.map(level => (Math.max(0, level - systemFloor) / range) ** 1.25)
  }

  function draw() {
    const { width, height } = canvas.getBoundingClientRect()
    if (!brush || width <= 82 || height < 2 * radius) return false
    const ratio = window.devicePixelRatio || 1
    const pixelWidth = Math.round(width * ratio)
    const pixelHeight = Math.round(height * ratio)
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight
    brush.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0)
    brush.clearRect(0, 0, width, height)

    const columns = Math.floor(width / columnPitch)
    const intervals = Math.floor((height - 2 * radius) / rowPitch)
    const step = intervals ? (height - 2 * radius) / intervals : 0
    const signal = active ? readSignal() : null
    const levels = signal?.levels?.length ? systemDisplayLevels(signal.levels) : null
    if (!levels) systemFloor = null
    const bins = signal?.bins
    const bands = bins?.length && signal.sampleRate > 0 ? binRanges(columns, bins.length, signal.sampleRate) : null

    brush.fillStyle = getComputedStyle(canvas).color
    brush.beginPath()
    for (let column = 0; column < columns; column++) {
      let level = 0
      if (bands) {
        const [start, end] = bands[column]
        const energy = rms(bins, start, end, 255)
        level = Math.min(1, Math.max(0, (energy - .08) * 1.32)) ** 1.05
      } else if (levels?.length) {
        level = resampleLevel(levels, column, columns)
      }
      const x = (column + .5) * width / columns
      const topRow = Math.round(level * intervals)
      for (let row = 0; row <= topRow; row++) {
        const y = height - radius - row * step
        brush.moveTo(x + radius, y)
        brush.arc(x, y, radius, 0, 2 * Math.PI)
      }
    }
    brush.fill()
    return true
  }

  // Hidden or narrow composers sleep until a resize or visibility change.
  // With no audio we repaint only when the appearance or dimensions change.
  function refresh() {
    clearTimeout(timer)
    if (disposed || document.hidden) return
    if (draw() && active) timer = window.setTimeout(refresh, reducedMotion.matches ? 240 : 35)
  }

  const size = new ResizeObserver(refresh)
  size.observe(canvas)
  const palette = new MutationObserver(refresh)
  palette.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] })
  reducedMotion.addEventListener('change', refresh)
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('resize', refresh)
  refresh()

  return {
    setActive(next) {
      if (disposed || active === Boolean(next)) return
      active = Boolean(next)
      if (!active) systemFloor = null
      refresh()
    },
    refresh,
    dispose() {
      disposed = true
      clearTimeout(timer)
      size.disconnect()
      palette.disconnect()
      reducedMotion.removeEventListener('change', refresh)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('resize', refresh)
    },
  }
}
