const soundtrack = (() => {
  const musicBase = 'https://web.hycdn.cn/endfield/activity/SZrxKsul0gtmYnag/resonantia/assets/audios/'
  const websiteTracks = {
    engine: ['机械之声', '卡缪', 'bgm_camille.4ef467.mp3'],
    mortals: ['尘世之声', '庄方宜', 'bgm_zhuangfangyi.364709.mp3'],
    self: ['自我之声', '佩丽卡', 'bgm_perlica.b440d7.mp3'],
    nature: ['自然之声', '莱万汀', 'bgm_laevatain.5c1672.mp3'],
    life: ['生灵之声', '陈千语', 'bgm_chenqianyu.b1a5f3.mp3'],
  }
  const audio = document.getElementById('chapter-audio')
  const buttons = [document.getElementById('track-toggle'), document.getElementById('global-audio')]
  const trackSymbol = document.getElementById('track-symbol')
  const globalSymbol = document.getElementById('global-audio-symbol')
  const trackName = document.getElementById('track-name')
  const trackOrigin = document.getElementById('track-origin')
  const status = document.getElementById('track-status')
  const liveStatus = document.getElementById('audio-status')
  const volume = document.getElementById('track-volume')
  const filePicker = document.getElementById('track-file')
  const clear = document.getElementById('clear-track')
  const chapterTracks = new Map()
  let chapter = 'self'
  let request = 0
  let wantsPlayback = false
  let assigningChapter = chapter

  audio.volume = Number(volume.value) / 100

  function report(message = '') {
    status.hidden = message === ''
    status.textContent = message
    liveStatus.textContent = message
  }

  function updateControls() {
    const [title, artist, file] = websiteTracks[chapter]
    const track = chapterTracks.get(chapter) ?? { src: musicBase + file, title, artist }
    trackName.textContent = track.title
    trackName.title = track.title
    trackOrigin.textContent = track.artist ? '互动站配乐 · ' + track.artist : '本章的本地音频'
    clear.hidden = Boolean(track.artist)
    const label = wantsPlayback ? '暂停音乐' : '播放音乐'
    for (const button of buttons) {
      button.dataset.playing = String(wantsPlayback)
      button.setAttribute('aria-label', label)
      button.title = label
    }
    trackSymbol.textContent = wantsPlayback ? 'Ⅱ' : '▶'
    globalSymbol.textContent = wantsPlayback ? 'Ⅱ' : '♪'
    return track
  }

  async function play(track) {
    const attempt = ++request
    wantsPlayback = true
    updateControls()
    report()
    if (audio.getAttribute('src') !== track.src) audio.src = track.src
    try {
      await audio.play()
    } catch {
      if (attempt !== request) return
      wantsPlayback = false
      updateControls()
      report(track.artist ? '官网音频暂时无法播放，可重试或选择本地音频。' : '这段音频无法播放，请试试 MP3、WAV 或 OGG。')
    }
  }

  function toggle() {
    if (!wantsPlayback) {
      play(updateControls())
      return
    }
    request++
    wantsPlayback = false
    audio.pause()
    updateControls()
    report()
  }

  function selectChapter(next) {
    chapter = next
    const track = updateControls()
    report()
    if (wantsPlayback && audio.getAttribute('src') !== track.src) play(track)
  }

  function setTrack(key, file) {
    const previous = chapterTracks.get(key)
    if (file) chapterTracks.set(key, { src: URL.createObjectURL(file), title: file.name })
    else chapterTracks.delete(key)
    if (key === chapter) selectChapter(key)
    if (previous) {
      if (!wantsPlayback && audio.getAttribute('src') === previous.src) {
        audio.removeAttribute('src')
        audio.load()
      }
      URL.revokeObjectURL(previous.src)
    }
  }

  for (const button of buttons) button.addEventListener('click', toggle)
  volume.addEventListener('input', () => { audio.volume = Number(volume.value) / 100 })
  document.getElementById('choose-track').addEventListener('click', () => {
    assigningChapter = chapter
    filePicker.click()
  })
  filePicker.addEventListener('change', () => {
    if (filePicker.files.length) setTrack(assigningChapter, filePicker.files[0])
    filePicker.value = ''
  })
  clear.addEventListener('click', () => {
    setTrack(chapter, null)
    document.getElementById('choose-track').focus()
  })
  audio.addEventListener('error', () => {
    if (!wantsPlayback || !audio.error || audio.currentSrc !== audio.src) return
    wantsPlayback = false
    const track = updateControls()
    report(track.artist ? '官网音频连接中断，点播放重试。' : '音频解码中断，请重新选择文件。')
  })

  updateControls()
  return { selectChapter }
})()
