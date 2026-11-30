// Preserved 0.4.2 adapter. Pair with intro-runtime.js and the ef-intro styles.
function IntroOverlay() {
  const current = useStore()
  const text = COPY[current.language]
  const host = useRef(null)
  const dialog = useRef(null)
  const playback = useRef(null)
  const close = () => patch({ introChapter: null, introWaiting: false })

  useLayoutEffect(() => {
    if (!current.introChapter) return
    const popup = dialog.current
    const trigger = introTrigger
    const meta = META[current.introChapter]
    if (document.querySelector(HOST_BOOT_SELECTOR)) { close(); return }
    popup.showModal()
    const intro = mountIntro(host.current, {
      idle: media(meta.idle),
      color: media(meta.card),
      emblemIdle: media(meta.emblemIdle),
      emblem: media(meta.emblem),
      canEnter: () => !state.introWaiting,
      copy: () => COPY[state.language],
      waitLimitMs: INTRO_WAIT_LIMIT_MS,
      onDone: close,
    })
    playback.current = intro
    host.current.focus({ preventScroll: true })
    return () => {
      playback.current = null
      intro.dispose()
      const wasOpen = popup.open
      popup.close()
      if (wasOpen) restoreDialogFocus(trigger, popup, () => {
        const composer = findConversation()?.content.querySelector('[data-composer-seat]')
        return composer?.querySelector('textarea:not(:disabled), [contenteditable="true"]')
          ?? document.querySelector('.ef-header-group > button')
      })
    }
  }, [current.introChapter])

  useLayoutEffect(() => {
    const root = host.current
    if (!root || !current.introChapter) return
    const title = META[current.introChapter][current.language]
    const figure = root.querySelector('.ef-intro-figure')
    root.querySelector('.ef-intro-title').textContent = title
    figure.setAttribute('aria-label', title)
    playback.current?.sync()
  }, [current.introChapter, current.introWaiting, current.language])

  if (!current.introChapter) return null
  return h('dialog', {
    ref: dialog, className: 'ef-modal ef-modal-intro', lang: current.language, role: 'dialog',
    'aria-label': text.introTitle, 'aria-modal': true,
    onCancel: (event) => { event.preventDefault() },
    onKeyDown: (event) => {
      if (event.key !== 'Escape' && event.key !== 'Tab') return
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') return
      const figure = host.current.querySelector('.ef-intro-figure')
      if (!figure.disabled) figure.focus({ preventScroll: true })
    },
  }, h('div', {
    ref: host, className: 'ef-intro', tabIndex: -1, 'data-phase': 'loading',
    'data-waiting-host': current.introWaiting || undefined,
  }))
}
