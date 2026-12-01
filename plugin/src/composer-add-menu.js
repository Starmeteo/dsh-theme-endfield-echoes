function bindComposerAddMenu(card, controller) {
  const button = card.querySelector('button[class$="_add"][aria-haspopup="listbox"]')
  if (!button || !controller?.menu || typeof controller.dismiss !== 'function') return () => {}

  let launchedHere = false
  let pressedOpen = false
  let disposed = false
  let settlement = null

  const isOpen = () => controller.menu.getSnapshot().open
  function setExpanded(expanded) {
    if (button.getAttribute('aria-expanded') !== String(expanded)) {
      button.setAttribute('aria-expanded', String(expanded))
    }
  }
  function release() {
    if (!launchedHere) return
    launchedHere = false
    setExpanded(controller.launcher.getSnapshot() === 'command')
  }
  function sync() {
    if (disposed || settlement !== null || !launchedHere) return
    if (isOpen()) setExpanded(true)
    else release()
  }

  function pointerDown(event) {
    pressedOpen = launchedHere && isOpen() && button.contains(event.target)
    if (!launchedHere || !isOpen() || pressedOpen || event.target.closest('[data-trigger-menu]')) return
    // NEXT already handles pointers outside the composer. Its exemption for
    // the whole card also covers the editor, the spectrum and sibling tools.
    controller.dismiss()
  }
  function click(event) {
    if (!button.contains(event.target) || button.disabled) return
    const close = (event.detail > 0 && pressedOpen) || (launchedHere && isOpen())
    pressedOpen = false
    launchedHere = true
    // Let the native click restore the editor selection and toggle normally.
    // Caret tracking can clear the launcher while its list remains open.
    // A trusted click may drain microtasks between our capture listener and
    // React's root bubble listener. Settle after the entire click dispatch.
    clearTimeout(settlement)
    settlement = setTimeout(() => {
      settlement = null
      if (close && isOpen()) controller.dismiss()
      sync()
    }, 0)
  }
  function editorInput(event) {
    // A typed / or @ now belongs to the host's regular suggestion flow.
    if (event.target.closest('[data-composer-input]')) release()
  }
  // Native subscriptions may publish several states during one activation.
  const unsubscribe = controller.menu.subscribe(() => {
    if (launchedHere) queueMicrotask(sync)
  })
  const expanded = new MutationObserver(sync)
  expanded.observe(button, { attributes: true, attributeFilter: ['aria-expanded'] })
  card.addEventListener('pointerdown', pointerDown, true)
  card.addEventListener('click', click, true)
  card.addEventListener('input', editorInput, true)
  return () => {
    disposed = true
    clearTimeout(settlement)
    expanded.disconnect()
    unsubscribe()
    card.removeEventListener('pointerdown', pointerDown, true)
    card.removeEventListener('click', click, true)
    card.removeEventListener('input', editorInput, true)
    release()
  }
}
