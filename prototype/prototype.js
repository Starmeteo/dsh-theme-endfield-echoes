const byId = (id) => document.getElementById(id)
const root = document.documentElement
const narrow = matchMedia('(max-width: 900px)')
const systemDark = matchMedia('(prefers-color-scheme: dark)')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const draft = byId('draft')
const send = byId('send')
const scroll = byId('main-scroll')
const sidebar = byId('sidebar')
const chapters = byId('chapters')
const sessionFilter = byId('session-filter')
const sessionList = byId('session-list')
const modelChoice = byId('model-choice')
const modelPicker = modelChoice.parentElement
const attachmentPicker = byId('attachment')
const chapterButtons = [...byId('chapter-list').querySelectorAll('button')]
const appearanceButtons = [...byId('appearance-menu').querySelectorAll('button')]
const coverCache = new Map()

const sample = `
  <article class="message message-you">
    <div class="reply-role" lang="en">YOU</div>
    <p>想做一个 DSH 的「终末回响」主题。首页有演出感，实际写代码和读长回复的时候也要舒服。帮我拆一下这两种情况。</p>
  </article>
  <article class="message message-assistant">
    <div class="reply-role" lang="en">DEEPSEEK</div>
    <h1>让舞台退到正文之外</h1>
  <p>首页可以完整地看到五人的站位、舞台桁架和唱片装置。打开旧会话或发出第一条消息后，唱片纹留在阅读区的浅层，输入框始终留在窗口底部。</p>
    <h2>舞台怎么留下来</h2>
    <ul>
      <li><strong>导航。</strong>当前会话用铜金轨道和端点定位。长标题截断，完整名称仍可读。</li>
      <li><strong>阅读。</strong>正文限宽，保持段落之间的空白。代码块有独立底色和固定的复制入口。</li>
      <li><strong>篇章。</strong>方形封面和配乐停靠在右侧。阅读需要更多空间时，可以随手关闭。</li>
    </ul>
    <figure class="code">
      <figcaption><span>CSS</span><button type="button" data-copy>复制</button></figcaption>
      <pre><code><span class="code-key">.conversation</span> {
  max-inline-size: 48rem;
  margin-inline: auto;
  line-height: 1.75;
}</code></pre>
    </figure>
    <h2>切换时的反馈</h2>
    <table>
      <thead><tr><th scope="col">操作</th><th scope="col">界面反馈</th></tr></thead>
      <tbody>
        <tr><td>开启篇章</td><td>封面和配乐在侧栏内切换。输入草稿和阅读位置继续保留。</td></tr>
        <tr><td>进入会话</td><td>舞台从中心退下，回复从阅读列顶部开始排布。</td></tr>
        <tr><td>切换外观</td><td>界面改用暖白纸色或煤黑色，同一段文本保持在当前视野。</td></tr>
      </tbody>
    </table>
    <p>验收时可以用包含代码块、表格和多段正文的长消息检查滚动，再用键盘返回输入框继续写。</p>
  </article>`

const sessions = new Map([
  ['new', { title: '新会话', draft: '', seed: '', messages: [], scrollTop: 0 }],
  ['long', { title: '终末回响 · 主题设计讨论', draft: '', seed: sample, messages: [], scrollTop: 0 }],
  ['skin', {
    title: '深浅色界面笔记', draft: '', scrollTop: 0,
    seed: '<article class="message message-assistant"><div class="reply-role" lang="en">DEEPSEEK</div><h1>夜场与日场</h1><p>夜场使用带暖调的深灰表面，日场以暖白纸色为主。两个外观共用铜金选中态。切换外观时，保留当前会话与输入焦点。</p></article>',
    messages: [],
  }],
  ['art', {
    title: '篇章画稿整理', draft: '', scrollTop: 0,
    seed: '<article class="message message-assistant"><div class="reply-role" lang="en">DEEPSEEK</div><h1>五个演出篇章</h1><p>机械之声、尘世之声、自我之声、自然之声、生灵之声。切换右侧篇章可查看封面、试听配乐。</p></article>',
    messages: [],
  }],
])

let current = 'new'
let desktopChapters = true
let drawer = null
let appearance = 'dark'
let pending = null
let nextSession = 1
let selectedChapter = 'self'
let chapterRevision = 0

function renderSessions() {
  const query = sessionFilter.value.trim().toLocaleLowerCase()
  const rows = [...sessions].filter(([, session]) => session.title.toLocaleLowerCase().includes(query))
  sessionList.replaceChildren(...rows.map(([id, session]) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'session-entry'
    button.dataset.session = id
    button.title = session.title
    if (id === current) button.setAttribute('aria-current', 'page')
    const label = document.createElement('span')
    label.textContent = session.title
    button.append(label)
    return button
  }))
  byId('no-sessions').hidden = rows.length > 0
}

function appendMessage(session, { role, text }) {
  const article = document.createElement('article')
  article.className = 'message ' + (role === 'YOU' ? 'message-you' : 'message-assistant')
  const label = document.createElement('div')
  label.lang = 'en'
  label.className = 'reply-role'
  label.textContent = role
  const body = document.createElement('p')
  body.textContent = text
  body.style.whiteSpace = 'pre-wrap'
  article.append(label, body)
  session.append(article)
}

function updateSend() {
  const replying = pending?.id === current
  send.classList.toggle('is-replying', replying)
  byId('send-label').textContent = replying ? '停止' : '发送'
  send.querySelector('.send-icon').textContent = replying ? '■' : '↑'
  send.disabled = !replying && !draft.value.trim()
}

function renderConversation(scrollToEnd = false) {
  const session = sessions.get(current)
  byId('session-title').textContent = session.title
  const stage = byId('stage')
  const conversation = byId('conversation')
  const hasMessages = session.seed !== '' || session.messages.length > 0
  stage.hidden = hasMessages
  conversation.hidden = !hasMessages
  conversation.innerHTML = session.seed
  session.messages.forEach((message) => appendMessage(conversation, message))
  byId('show-sample').hidden = current === 'long'
  scroll.scrollTop = scrollToEnd ? scroll.scrollHeight : session.scrollTop
  updateSend()
}

function renderAttachment() {
  const attachment = sessions.get(current).attachment
  byId('attachment-chip').hidden = !attachment
  byId('attachment-name').textContent = attachment?.name ?? ''
  byId('attachment-name').title = attachment?.name ?? ''
}

function openSession(id, focus = true) {
  const previous = sessions.get(current)
  previous.draft = draft.value
  previous.scrollTop = scroll.scrollTop
  current = id
  const session = sessions.get(id)
  draft.value = session.draft
  attachmentPicker.value = ''
  renderAttachment()
  renderSessions()
  renderConversation()
  if (drawer !== null) setDrawer(null, false)
  if (focus) draft.focus({ preventScroll: true })
}

function renderDrawers() {
  const sidebarOpen = narrow.matches && drawer === 'sidebar'
  const chaptersOpen = narrow.matches ? drawer === 'chapters' : desktopChapters
  const openingSidebar = sidebarOpen && !sidebar.classList.contains('is-open')
  const openingChapters = chaptersOpen && chapters.hidden
  sidebar.classList.toggle('is-open', sidebarOpen)
  chapters.classList.toggle('is-open', narrow.matches && chaptersOpen)
  chapters.hidden = !chaptersOpen
  byId('global-audio').hidden = chaptersOpen
  byId('toggle-nav').setAttribute('aria-expanded', String(sidebarOpen))
  byId('toggle-chapters').setAttribute('aria-expanded', String(chaptersOpen))
  byId('scrim').hidden = drawer === null || !narrow.matches
  byId('main').inert = narrow.matches && drawer !== null
  if (!reducedMotion.matches) {
    if (openingSidebar) revealDrawer(sidebar, -1)
    if (openingChapters) revealDrawer(chapters, 1)
  }
}

function revealDrawer(panel, direction) {
  panel.getAnimations().forEach((animation) => animation.cancel())
  panel.animate([
    { opacity: 0, transform: 'translateX(' + direction * 22 + 'px)' },
    { opacity: 1, transform: 'translateX(0)' },
  ], { duration: 240, easing: 'cubic-bezier(.16,1,.3,1)' })
}

function setDrawer(next, restoreFocus = true) {
  const previous = drawer
  drawer = next
  renderDrawers()
  if (next === 'sidebar') byId('new-session').focus()
  if (next === 'chapters') byId('close-chapters').focus()
  if (next === null && previous && restoreFocus) {
    byId(previous === 'sidebar' ? 'toggle-nav' : 'toggle-chapters').focus()
  }
}

function toggleChapters() {
  if (narrow.matches) {
    setDrawer(drawer === 'chapters' ? null : 'chapters')
    return
  }
  desktopChapters = !desktopChapters
  renderDrawers()
  if (!desktopChapters) byId('toggle-chapters').focus()
}

function setAppearance(mode) {
  appearance = mode
  root.dataset.theme = mode === 'system' ? (systemDark.matches ? 'dark' : 'light') : mode
  for (const button of appearanceButtons) button.setAttribute('aria-pressed', String(button.dataset.appearance === mode))
  byId('appearance-label').textContent = { dark: '深色', light: '浅色', system: '系统' }[mode]
}

function showAppearanceMenu(open, restoreFocus = false) {
  const menu = byId('appearance-menu')
  menu.hidden = !open
  const trigger = byId('appearance')
  trigger.setAttribute('aria-expanded', String(open))
  if (open) menu.querySelector('[aria-pressed="true"]').focus()
  if (!open && restoreFocus) trigger.focus()
}

function prepareCover(chapter) {
  if (coverCache.has(chapter)) return coverCache.get(chapter)
  const image = new Image(893, 893)
  image.alt = ''
  image.src = '../plugin/assets/covers/' + chapter + '.jpg'
  const ready = image.decode().then(() => image).catch((error) => {
    coverCache.delete(chapter)
    throw error
  })
  coverCache.set(chapter, ready)
  return ready
}

function swapCover(cover, animate) {
  const sleeve = byId('record-sleeve')
  const previous = byId('chapter-cover')
  previous.removeAttribute('id')
  cover.id = 'chapter-cover'
  sleeve.getAnimations({ subtree: true }).forEach((animation) => animation.cancel())
  sleeve.replaceChildren(cover)
  if (!animate || reducedMotion.matches) return

  const bands = [
    { clip: 'inset(0 0 67% 0)', shift: -14, delay: 38 },
    { clip: 'inset(33% 0 33% 0)', shift: 16, delay: 0 },
    { clip: 'inset(67% 0 0 0)', shift: -14, delay: 76 },
  ]
  const layers = bands.map(({ clip }) => {
    const layer = cover.cloneNode(false)
    layer.removeAttribute('id')
    layer.style.clipPath = clip
    return layer
  })
  sleeve.replaceChildren(previous, cover, ...layers)
  const settle = cover.animate([{ opacity: 0 }, { opacity: 0, offset: .94 }, { opacity: 1 }], {
    duration: 250,
    fill: 'backwards',
  })
  layers.forEach((layer, index) => {
    const { shift, delay } = bands[index]
    layer.animate([
      { opacity: 0, transform: 'translateX(' + shift + 'px)' },
      { opacity: 1, transform: 'translateX(0)' },
    ], { duration: 160, delay, fill: 'both', easing: 'cubic-bezier(.16,1,.3,1)' })
  })
  settle.finished.then(() => {
    if (previous.id !== 'chapter-cover') previous.remove()
    layers.forEach((layer) => layer.remove())
  }, () => {})
}

async function setChapter(button, { animate = true, notify = true } = {}) {
  const chapter = button.dataset.chapter
  const revision = ++chapterRevision
  if (selectedChapter === chapter) return
  const title = button.querySelector('strong').textContent
  let cover
  try {
    cover = await prepareCover(chapter)
  } catch {
    if (revision === chapterRevision) byId('status').textContent = title + '的封面未能加载，可以再试一次'
    return
  }
  if (revision !== chapterRevision) return

  swapCover(cover, animate)
  selectedChapter = chapter
  for (const row of chapterButtons) row.setAttribute('aria-pressed', String(row === button))
  soundtrack.selectChapter(chapter)
  try { localStorage.setItem('echoes-preview-chapter', chapter) } catch {}
  if (notify) byId('status').textContent = '已切换到' + title
}

function stopReply() {
  clearTimeout(pending.timer)
  pending = null
  updateSend()
  byId('status').textContent = '已停止演示回复'
}

byId('composer').addEventListener('submit', (event) => {
  event.preventDefault()
  if (pending?.id === current) {
    stopReply()
    return
  }
  const text = draft.value.trim()
  if (!text) return
  if (pending) stopReply()
  const session = sessions.get(current)
  const file = session.attachment
  const firstMessage = session.seed === '' && session.messages.length === 0
  if (firstMessage) session.title = text.replace(/\s+/g, ' ').slice(0, 24)
  session.messages.push({ role: 'YOU', text: file ? text + '\n附件  ' + file.name : text })
  draft.value = ''
  session.draft = ''
  delete session.attachment
  attachmentPicker.value = ''
  renderAttachment()
  renderSessions()
  const id = current
  pending = {
    id,
    timer: setTimeout(() => {
      session.messages.push({ role: 'DEEPSEEK', text: '界面演示已完成。你可以继续输入，也可以从左栏切换会话，查看草稿和阅读位置的保留效果。' })
      pending = null
      if (current === id) renderConversation(true)
      byId('status').textContent = '演示回复完成'
    }, 1150),
  }
  renderConversation(true)
  if (!reducedMotion.matches) {
    const highlight = byId('composer')
    highlight.getAnimations().forEach((animation) => animation.cancel())
    highlight.animate([{ borderColor: 'var(--accent)' }, { borderColor: 'var(--track)' }], {
      duration: 320, easing: 'cubic-bezier(.16,1,.3,1)',
    })
  }
  byId('status').textContent = '正在演示回复'
  draft.focus({ preventScroll: true })
})

draft.addEventListener('input', updateSend)
draft.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
    event.preventDefault()
    if (pending?.id !== current) byId('composer').requestSubmit()
  }
})

byId('new-session').addEventListener('click', () => {
  const existing = sessions.get('new')
  if (existing.messages.length > 0) {
    const savedId = 'draft-' + nextSession++
    sessions.set(savedId, existing)
    sessions.set('new', { title: '新会话', seed: '', draft: '', messages: [], scrollTop: 0 })
    if (current === 'new') current = savedId
    if (pending?.id === 'new') stopReply()
  }
  sessionFilter.value = ''
  openSession('new')
})
byId('show-sample').addEventListener('click', () => {
  openSession('long', false)
  byId('session-title').focus({ preventScroll: true })
})
sessionFilter.addEventListener('input', renderSessions)
sessionFilter.addEventListener('keydown', (event) => {
  if (event.isComposing || event.keyCode === 229) return
  const first = sessionList.querySelector('button')
  if (!first) return
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    first.focus()
  } else if (event.key === 'Enter' && sessionFilter.value.trim()) {
    event.preventDefault()
    openSession(first.dataset.session)
  }
})
sessionList.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
  const row = event.target.closest('[data-session]')
  if (!row) return
  event.preventDefault()
  const next = event.key === 'ArrowUp' ? row.previousElementSibling ?? sessionFilter : row.nextElementSibling
  next?.focus()
})
sessionList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-session]')
  if (button) openSession(button.dataset.session)
})
byId('toggle-nav').addEventListener('click', () => setDrawer(drawer === 'sidebar' ? null : 'sidebar'))
byId('toggle-chapters').addEventListener('click', toggleChapters)
byId('close-chapters').addEventListener('click', toggleChapters)
byId('scrim').addEventListener('click', () => setDrawer(null))
byId('appearance').addEventListener('click', () => showAppearanceMenu(byId('appearance-menu').hidden))
appearanceButtons.forEach((button) => button.addEventListener('click', () => {
  setAppearance(button.dataset.appearance)
  showAppearanceMenu(false, true)
}))
chapterButtons.forEach((button) => button.addEventListener('click', () => setChapter(button)))
byId('preview-intro').addEventListener('click', () => {
  const row = chapterButtons.find((button) => button.dataset.chapter === selectedChapter)
  window.previewEchoesIntro({ chapter: selectedChapter, title: row.querySelector('strong').textContent })
})
byId('attach').addEventListener('click', () => attachmentPicker.click())
attachmentPicker.addEventListener('change', () => {
  if (!attachmentPicker.files[0]) return
  sessions.get(current).attachment = attachmentPicker.files[0]
  attachmentPicker.value = ''
  renderAttachment()
})
byId('remove-attachment').addEventListener('click', () => {
  delete sessions.get(current).attachment
  renderAttachment()
  byId('attach').focus({ preventScroll: true })
})
document.querySelectorAll('[data-model]').forEach((button) => button.addEventListener('click', () => {
  byId('model-choice-label').textContent = button.dataset.model
  modelPicker.open = false
  modelChoice.focus()
}))
byId('conversation').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-copy]')
  if (!button) return
  const code = button.closest('figure').querySelector('code').textContent
  try {
    await navigator.clipboard.writeText(code)
    button.textContent = '已复制'
  } catch {
    window.getSelection()?.selectAllChildren(button.closest('figure').querySelector('code'))
    button.textContent = '已选中'
  }
})

document.addEventListener('pointerdown', (event) => {
  if (!event.target.closest('#appearance-menu, #appearance')) showAppearanceMenu(false)
  if (modelPicker.open && !modelPicker.contains(event.target)) modelPicker.open = false
})
document.addEventListener('keydown', (event) => {
  if (!event.isComposing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    if (narrow.matches) setDrawer('sidebar')
    sessionFilter.focus()
  }
  if (event.key === 'Escape') {
    if (!byId('appearance-menu').hidden) showAppearanceMenu(false, true)
    else if (modelPicker.open) {
      modelPicker.open = false
      modelChoice.focus()
    } else if (document.activeElement === sessionFilter && sessionFilter.value) {
      event.preventDefault()
      sessionFilter.value = ''
      renderSessions()
    } else if (drawer !== null) setDrawer(null)
  }
})
narrow.addEventListener('change', () => setDrawer(null, false))
systemDark.addEventListener('change', () => {
  if (appearance === 'system') setAppearance('system')
})

renderSessions()
renderDrawers()
updateSend()
try {
  const saved = localStorage.getItem('echoes-preview-chapter')
  const row = chapterButtons.find((button) => button.dataset.chapter === saved)
  if (row) setChapter(row, { animate: false, notify: false })
} catch {}
window.addEventListener('load', () => {
  for (const button of chapterButtons) prepareCover(button.dataset.chapter).catch(() => {})
}, { once: true })
