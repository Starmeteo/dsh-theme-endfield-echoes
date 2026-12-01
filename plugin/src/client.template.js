try {
window.__ModuleLoader__.load({
  id: __PKG__,
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const { useModalLayer } = require('@deepseek-ai/dsh-client-ui-primitives')
    const h = React.createElement
    const { useState, useEffect, useLayoutEffect, useRef, useSyncExternalStore } = React

    const PKG = __PKG__
    const TOKENS = __TOKENS__
    const CHAPTERS = __CHAPTERS__
    const INTRO_CAST = __INTRO_CAST__
    const INTRO_VIDEO_TARGETS = __INTRO_VIDEO_TARGETS__
    const STYLES = __STYLES__

    const LEGACY_TAB_KIND = 'chapters'
    const DRAWER_ID = PKG + '-programme'
    const PREF_KEY = 'dsh-endfield-echoes'
    const START_KEY = PREF_KEY + ':opened'
    const HOST_BOOT_SELECTOR = '[data-dsh-boot]'
    const INTRO_WAIT_LIMIT_MS = 12000

    const ORDER = CHAPTERS.order
    const META = CHAPTERS.items
    const mediaRoot = new URL('/endfield-echoes/media/', document.baseURI)
    const media = (path) => new URL(path, mediaRoot).href

    const COPY = {
      zh: {
        panel: '演出篇章', open: '篇章', play: '播放音乐', pause: '暂停音乐',
        volume: '音量', choose: '为本章选音频', restore: '恢复官方配乐', preview: '预演开场',
        enter: '点选人物进入', enterFallback: '确认当前篇章，进入工作台', intro: '启动开场',
        introHint: '新窗口首次进入会话时使用。系统开启「减少动态效果」时会跳过视频。',
        introVideo: '播放开场视频', introVideoHint: '播放约 7 秒的静音演出片段。',
        introInteraction: '人物选择', introInteractionHint: '点选剪影中的一位人物，以对应篇章进入工作台。',
        modeBoth: '视频结束后进入人物选择。', modeVideo: '视频结束后直接进入工作台。',
        modeInteraction: '直接显示五人剪影，等待选择。', modeOff: '开场已关闭。开启任意一项即可预演。',
        previewOff: '开场已关闭', settings: '终末回响', chapter: '当前篇章',
        defaultWorkspace: '默认工作区',
        replay: '立即预演', sound: '官网配乐', local: '本地音频', close: '关闭篇章',
        audioFailed: '音频无法播放。请重试或选择本地音频。', coverFailed: '封面加载失败，请重试。',
        context: '上下文', spectrum: '输入框音频频谱', systemSound: '响应系统声音',
        systemSoundHint: '开启后会响应电脑里正在播放的音乐和视频。本次窗口有效，关闭后恢复跟随篇章配乐。',
        systemSoundUnavailable: '此功能需要 Windows x64 版 DSH NEXT。',
        systemSoundStarting: '正在连接系统声音…', systemSoundReady: '正在响应系统声音。',
        systemSoundFailed: '无法读取系统声音，频谱已恢复跟随篇章配乐。可重新开启。',
        systemSoundUnloaded: '当前宿主尚未加载系统声音服务。请完全退出并重新打开 DSH NEXT，再开启此项。',
        systemSoundBusy: '系统声音正在另一个窗口使用。关闭那个窗口里的开关后再试。',
        introTitle: '篇章开场', starting: '正在载入 DSH', preparing: '正在准备舞台', chooseFigure: '选择一位人物', eventName: '终末回响', eventTitle: '镌宇留声',
      },
      en: {
        panel: 'Concert Programme', open: 'Chapters', play: 'Play music', pause: 'Pause music',
        volume: 'Volume', choose: 'Choose audio', restore: 'Restore official', preview: 'Preview intro',
        enter: 'Click the figure to enter', enterFallback: 'Confirm this chapter to enter', intro: 'Launch intro',
        introHint: 'Used when a new window first opens a conversation. Reduced motion skips the video.',
        introVideo: 'Play opening video', introVideoHint: 'Play a seven-second concert clip without sound.',
        introInteraction: 'Character selection', introInteractionHint: 'Choose a silhouette to enter the workspace with that chapter.',
        modeBoth: 'The video leads into character selection.', modeVideo: 'The workspace opens when the video ends.',
        modeInteraction: 'Start with the five silhouettes and choose a character.', modeOff: 'The intro is off. Enable either option to preview it.',
        previewOff: 'Intro is off', settings: 'Endfield Echoes', chapter: 'Current chapter',
        defaultWorkspace: 'Default workspace',
        replay: 'Preview now', sound: 'Official track', local: 'Local audio', close: 'Close chapters',
        audioFailed: 'Could not play audio. Try again or choose a local file.', coverFailed: 'Could not load the cover. Try again.',
        context: 'Context', spectrum: 'Composer spectrum', systemSound: 'React to system audio',
        systemSoundHint: 'Responds to music and video playing on this PC. This window only. Turn off to follow chapter music.',
        systemSoundUnavailable: 'This feature requires DSH NEXT for Windows x64.',
        systemSoundStarting: 'Connecting to system audio…', systemSoundReady: 'Responding to system audio.',
        systemSoundFailed: 'System audio is unavailable. The spectrum is following chapter music again. Turn on to retry.',
        systemSoundUnloaded: 'The host has not loaded the system audio service. Quit and reopen DSH NEXT, then turn this back on.',
        systemSoundBusy: 'System audio is in use in another window. Turn it off there and try again.',
        introTitle: 'Chapter intro', starting: 'Starting DSH', preparing: 'Preparing the stage', chooseFigure: 'Choose a performer', eventName: 'Cosmic Whispers', eventTitle: 'Resonantia',
      },
    }
    const hostLanguage = (locale) => /^zh(?:[-_]|$)/i.test(locale.getSnapshot().active) ? 'zh' : 'en'

    // ---------------------------------------------------------------- store

    const prefs = { chapter: 'self', volume: 0.3, introVideoEnabled: true, introInteractionEnabled: true }
    try {
      const saved = JSON.parse(localStorage.getItem(PREF_KEY))
      if (saved && ORDER.includes(saved.chapter)) prefs.chapter = saved.chapter
      if (typeof saved?.volume === 'number' && Number.isFinite(saved.volume)) prefs.volume = Math.max(0, Math.min(1, saved.volume))
      // Older releases stored a single switch. The earlier bare `intro`
      // boolean described an open overlay and is not a preference.
      const previousIntro = saved?.introEnabled ?? saved?.intro?.enabled
      for (const key of ['introVideoEnabled', 'introInteractionEnabled']) {
        if (typeof saved?.[key] === 'boolean') prefs[key] = saved[key]
        else if (typeof previousIntro === 'boolean') prefs[key] = previousIntro
      }
    } catch {}

    let state = {
      ...prefs, language: 'zh', playing: false, audioError: false, coverError: false,
      sheet: false, introChapter: null, introWaiting: false, systemAudioState: 'off',
    }
    const listeners = new Set()
    const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }
    const snapshot = () => state
    const patch = (next) => { state = { ...state, ...next }; listeners.forEach((fn) => fn()) }
    const persist = () => {
      const { chapter, volume, introVideoEnabled, introInteractionEnabled } = state
      try { localStorage.setItem(PREF_KEY, JSON.stringify({ chapter, volume, introVideoEnabled, introInteractionEnabled })) } catch {}
    }
    const useStore = () => useSyncExternalStore(subscribe, snapshot, snapshot)
    const hasIntro = (preferences) => preferences.introVideoEnabled || preferences.introInteractionEnabled

    // ---------------------------------------------------------------- audio

    let audio
    let playbackRequest = 0
    let selectionRequest = 0
    const localTracks = new Map()
    const covers = new Map()
    const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const trackSource = (chapter) => localTracks.get(chapter) || media(META[chapter].audio)

    function ensureAudio() {
      if (audio) return audio
      audio = new Audio()
      audio.loop = true
      audio.preload = 'none'
      audio.volume = state.volume
      const element = audio
      audio.addEventListener('error', () => {
        if (audio === element && element.error && state.playing) patch({ playing: false, audioError: true })
      })
      return audio
    }

    async function startPlayback() {
      const request = ++playbackRequest
      const element = ensureAudio()
      prepareThemeAnalysis(element)
      element.volume = state.volume
      const source = trackSource(state.chapter)
      if (element.src !== source || element.error) element.src = source
      patch({ playing: true, audioError: false })
      try {
        await element.play()
      } catch {
        if (request === playbackRequest) patch({ playing: false, audioError: true })
      }
    }

    function stopPlayback() {
      playbackRequest++
      audio?.pause()
      patch({ playing: false })
    }

    function togglePlayback() {
      if (state.playing) stopPlayback()
      else void startPlayback()
    }

    function loadCover(chapter) {
      if (!covers.has(chapter)) {
        const image = new Image()
        image.src = media(META[chapter].cover)
        covers.set(chapter, image.decode().then(() => image, (error) => {
          covers.delete(chapter)
          throw error
        }))
      }
      return covers.get(chapter)
    }

    async function selectChapter(chapter, { preloadCover = true } = {}) {
      const request = ++selectionRequest
      if (chapter === state.chapter) {
        patch({ coverError: false })
        return
      }
      if (preloadCover) {
        try {
          await loadCover(chapter)
        } catch {
          if (request === selectionRequest) patch({ coverError: true })
          return
        }
      }
      if (request !== selectionRequest) return
      patch({ chapter, coverError: false, audioError: false })
      persist()
      if (state.playing) void startPlayback()
    }

    function setVolume(value) {
      patch({ volume: value })
      persist()
      if (audio) audio.volume = value
    }

    function replaceLocalTrack(chapter, file) {
      const previous = localTracks.get(chapter)
      if (file) localTracks.set(chapter, URL.createObjectURL(file))
      else localTracks.delete(chapter)
      patch({ audioError: false })
      if (state.playing && chapter === state.chapter) void startPlayback()
      if (previous) URL.revokeObjectURL(previous)
    }

    // ------------------------------------------------------------- chapters

    const icon = (path) => h('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
      h('path', { d: path, stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }))

    const ICONS = {
      chapters: 'M3 3h10M3 8h7M3 13h10',
      play: 'M5 3.5v9l7-4.5z',
      pause: 'M5.5 3.5v9M10.5 3.5v9',
      close: 'M4 4l8 8M12 4l-8 8',
    }

    let drawerTrigger

    function SessionWorkspaceCrumb({ anchor, sessionId, useWorkspaces, useSessions, text }) {
      const ownerId = useSessions(({ byId }) => {
        let id = sessionId
        const visited = new Set([id])
        while (byId[id]?.origin === 'subagent' && byId[id].parentId && !visited.has(byId[id].parentId)) {
          id = byId[id].parentId
          visited.add(id)
        }
        return id
      })
      const sessionTitle = useSessions(({ byId }) => byId[sessionId]?.displayTitle)
      const workspace = useWorkspaces(({ items }) =>
        items.find(item => item.sessionIds.includes(sessionId))?.title ??
        items.find(item => item.sessionIds.includes(ownerId))?.title,
      )
      const label = workspace === 'default-workspace' ? text.defaultWorkspace : workspace
      const visible = Boolean(label)
      const [seat, setSeat] = useState(null)

      useLayoutEffect(() => {
        if (!visible) return
        const header = anchor.closest('header')
        // Match the navigation inside this utility seat's row. Keep the
        // host's own title, context menus and ancestor links in its tree.
        const crumbs = Array.from(header?.querySelectorAll('nav[aria-label]') ?? [])
          .find(nav => nav.parentElement?.parentElement?.contains(anchor))
        if (!crumbs) return
        const node = document.createElement('span')
        node.className = 'ef-session-workspace-crumb'
        crumbs.prepend(node)
        setSeat(node)
        return () => { node.remove() }
      }, [anchor, visible])

      if (!visible || !seat?.isConnected) return null
      return createPortal(h(React.Fragment, null,
        h('bdi', { className: 'ef-workspace-crumb-name', title: sessionTitle ? label + ' / ' + sessionTitle : label }, label),
        h('span', { className: 'ef-workspace-crumb-divider', 'aria-hidden': 'true' }, '/'),
      ), seat)
    }

    function HeaderControls({ sessionId, useWorkspaces, useSessions } = {}) {
      const current = useStore()
      const text = COPY[current.language]
      const [anchor, setAnchor] = useState(null)
      const hasWorkspaceHooks = sessionId && typeof useWorkspaces === 'function' && typeof useSessions === 'function'
      return h('span', { className: 'ef-header-group', ref: hasWorkspaceHooks ? setAnchor : undefined },
        h('button', {
          type: 'button', className: 'ef-header-btn', title: text.open, 'aria-label': text.open,
          'aria-expanded': current.sheet, 'aria-haspopup': 'dialog',
          'aria-controls': current.sheet ? DRAWER_ID : undefined,
          onClick: (event) => { drawerTrigger = event.currentTarget; patch({ sheet: true }) },
        }, icon(ICONS.chapters), h('span', { className: 'ef-header-label' }, text.open)),
        !current.sheet && h('button', {
          type: 'button', className: 'ef-header-btn', 'data-playing': current.playing,
          title: current.playing ? text.pause : text.play, 'aria-label': current.playing ? text.pause : text.play,
          'aria-pressed': current.playing,
          onClick: togglePlayback,
        }, icon(current.playing ? ICONS.pause : ICONS.play)),
        hasWorkspaceHooks && anchor && h(SessionWorkspaceCrumb, { anchor, sessionId, useWorkspaces, useSessions, text }),
      )
    }

    // --------------------------------------------------------- chapter panel

    function ChapterPanel({ onClose }) {
      const current = useStore()
      const { language } = current
      const text = COPY[language]
      const panel = useRef(null)
      const returnToPlayer = useRef(false)
      const fileInput = useRef(null)
      const audioPickerChapter = useRef(null)
      const local = localTracks.has(current.chapter)
      const [view, setView] = useState({ chapter: current.chapter, stage: 'card', visit: 0 })
      const stage = view.stage === 'album' || view.chapter === current.chapter ? view.stage : 'card'
      useLayoutEffect(() => {
        setView(previous => previous.chapter === current.chapter ? previous : {
          ...previous, chapter: current.chapter, outgoing: previous.chapter,
          stage: previous.stage === 'album' ? 'album' : 'card',
        })
      }, [current.chapter])

      function changeChapter(chapter) {
        const deck = panel.current?.querySelector('.ef-deck')
        if (chapter === current.chapter && !current.coverError && !deck?.hasAttribute('data-art-error')) return
        const displayed = deck?.dataset.displayedChapter || current.chapter
        returnToPlayer.current = false
        setView(previous => ({
          chapter, stage: previous.stage === 'album' ? 'album' : 'card', visit: previous.visit + 1,
          outgoing: chapter === displayed || reduced() || deck?.hasAttribute('data-art-error') ? null : displayed,
        }))
        void selectChapter(chapter, { preloadCover: false })
      }

      function changeStage(next) {
        const origin = panel.current?.querySelector('.ef-drawer-card')
        if (next === 'transforming') returnToPlayer.current = document.activeElement === origin
        const moveFocus = next === 'album' && (returnToPlayer.current || document.activeElement === origin)
        if (next === 'album') returnToPlayer.current = false
        setView(previous => ({ ...previous, chapter: current.chapter, stage: next, outgoing: null }))
        if (moveFocus) requestAnimationFrame(() => {
          const node = panel.current
          const active = document.activeElement
          if (node?.dataset.artStage === 'album' && (active === origin || active === document.body || active === node.closest('dialog'))) {
            node.querySelector('.ef-play')?.focus({ preventScroll: true })
          }
        })
      }

      const meta = META[current.chapter]
      const chapterName = meta[language]

      return h('div', { ref: panel, className: 'ef-panel', 'data-chapter': current.chapter, 'data-art-stage': stage },
        h('header', { className: 'ef-panel-head' },
          h('div', null,
            h('span', { className: 'ef-panel-kicker', lang: 'en', 'aria-hidden': 'true' }, '// PROGRAMME'),
            h('h2', { id: DRAWER_ID + '-title' }, text.panel),
          ),
          h('button', {
            type: 'button', className: 'ef-header-btn ef-drawer-close', onClick: onClose,
            'aria-label': text.close, title: text.close, 'data-modal-autofocus': '',
          }, icon(ICONS.close)),
        ),
        h('div', { className: 'ef-list', role: 'group', 'aria-label': text.panel },
          ORDER.map((key) => {
            const item = META[key]
            return h('button', {
              key, type: 'button', className: 'ef-chapter', 'aria-pressed': key === current.chapter,
              onClick: () => changeChapter(key), 'aria-label': item[language] + ' · ' + item[language === 'zh' ? 'roleZh' : 'roleEn'],
            },
              h('span', { className: 'ef-chapter-index' }, item.index),
              h('strong', null, item[language]),
            )
          }),
        ),
        h(ChapterArtwork, { key: current.chapter + ':' + view.visit, chapter: current.chapter,
          outgoing: view.chapter === current.chapter ? view.outgoing : view.chapter,
          language, stage, onStage: changeStage,
          onCoverError: () => patch({ coverError: true }) }),
        h('footer', { className: 'ef-panel-foot', hidden: stage !== 'album' },
          h('div', { className: 'ef-player' },
            h('button', {
              type: 'button', className: 'ef-play', 'data-playing': current.playing,
              'aria-label': current.playing ? text.pause : text.play, title: current.playing ? text.pause : text.play,
              onClick: togglePlayback,
            }, icon(current.playing ? ICONS.pause : ICONS.play)),
            h('div', { className: 'ef-track-meta' },
              h('strong', null, chapterName),
              h('small', null, (local ? text.local : text.sound) + ' · ' + meta[language === 'zh' ? 'roleZh' : 'roleEn']),
            ),
          ),
          h('div', { className: 'ef-album-details', hidden: stage !== 'album' },
            h('label', { className: 'ef-volume' },
              h('span', null, text.volume),
              h('input', {
                type: 'range', min: 0, max: 100, value: Math.round(current.volume * 100),
                'aria-label': text.volume,
                onChange: (event) => setVolume(Number(event.target.value) / 100),
              }),
            ),
            h('div', { className: 'ef-links' },
              h('button', {
                type: 'button', className: 'ef-link',
                onClick: () => { audioPickerChapter.current = current.chapter; fileInput.current?.click() },
              }, text.choose),
              local && h('button', { type: 'button', className: 'ef-link', onClick: () => replaceLocalTrack(current.chapter) }, text.restore),
              h('button', {
                type: 'button', className: 'ef-link ef-link-preview', onClick: previewIntro,
                disabled: !hasIntro(current), title: hasIntro(current) ? undefined : text.modeOff,
              }, hasIntro(current) ? text.preview : text.previewOff),
            ),
            h('input', {
              ref: fileInput, type: 'file', accept: 'audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.opus', hidden: true,
              onChange: (event) => {
                const file = event.target.files && event.target.files[0]
                if (file && audioPickerChapter.current) replaceLocalTrack(audioPickerChapter.current, file)
                event.target.value = ''
              },
            }),
          ),
          (current.audioError || current.coverError && stage === 'album') && h('p', { className: 'ef-status', role: 'status' }, current.audioError ? text.audioFailed : text.coverFailed),
        ),
      )
    }

    // ------------------------------------------------------------ settings

    let introTrigger

    function previewIntro() {
      if (!hasIntro(state)) return
      introTrigger = state.sheet ? drawerTrigger : document.activeElement
      patch({ sheet: false, introChapter: state.chapter, introWaiting: false })
    }

    function restoreDialogFocus(trigger, dialog, fallback) {
      queueMicrotask(() => {
        if (document.querySelector('dialog:modal, [aria-modal="true"]')) return
        const current = document.activeElement
        if (current !== document.body && current !== trigger && !dialog.contains(current)) return
        const target = trigger !== document.body && trigger?.isConnected ? trigger : fallback?.()
        target?.focus({ preventScroll: true })
      })
    }

    function SettingsSection({ close }) {
      const current = useStore()
      const text = COPY[current.language]
      const prefix = React.useId()
      const summary = current.introVideoEnabled
        ? (current.introInteractionEnabled ? text.modeBoth : text.modeVideo)
        : (current.introInteractionEnabled ? text.modeInteraction : text.modeOff)

      function option(key, label, hint) {
        const id = prefix + '-' + key
        return h('label', { className: 'ef-setting-row ef-intro-option' },
          h('span', { className: 'ef-option-copy' },
            h('strong', { id }, label), h('small', { id: id + '-hint' }, hint)),
          h('input', {
            type: 'checkbox', role: 'switch', checked: current[key],
            'aria-labelledby': id, 'aria-describedby': id + '-hint',
            onChange: (event) => { patch({ [key]: event.target.checked }); persist() },
          }),
        )
      }
      return h('div', { className: 'ef-settings' },
        h('fieldset', { className: 'ef-intro-options' },
          h('legend', null, text.intro),
          h('p', null, text.introHint),
          option('introVideoEnabled', text.introVideo, text.introVideoHint),
          option('introInteractionEnabled', text.introInteraction, text.introInteractionHint),
        ),
        h('div', { className: 'ef-setting-row ef-intro-preview' },
          h('span', { className: 'ef-option-copy' },
            h('strong', null, text.chapter + ' · ' + META[current.chapter][current.language]),
            h('small', { id: prefix + '-preview', role: 'status' }, summary)),
          h('button', {
            type: 'button', className: 'ef-btn', disabled: !hasIntro(current),
            'aria-describedby': prefix + '-preview',
            onClick: () => { close?.(); previewIntro() },
          }, text.replay),
        ),
        h('fieldset', { className: 'ef-intro-options' },
          h('legend', null, text.spectrum),
          h('label', { className: 'ef-setting-row ef-intro-option' },
            h('span', { className: 'ef-option-copy' },
              h('strong', { id: prefix + '-system-sound' }, text.systemSound),
              h('small', { id: prefix + '-system-sound-hint' },
                systemAudioAvailable() ? text.systemSoundHint : text.systemSoundUnavailable)),
            h('input', {
              type: 'checkbox', role: 'switch',
              checked: current.systemAudioState === 'starting' || current.systemAudioState === 'ready',
              disabled: !systemAudioAvailable(),
              'aria-labelledby': prefix + '-system-sound',
              'aria-describedby': prefix + '-system-sound-hint',
              onChange: (event) => event.target.checked ? void startSystemAudio() : stopSystemAudio(),
            }),
          ),
          current.systemAudioState !== 'off' && h('p', { role: 'status' }, {
            starting: text.systemSoundStarting, ready: text.systemSoundReady, failed: text.systemSoundFailed,
            unloaded: text.systemSoundUnloaded, busy: text.systemSoundBusy,
          }[current.systemAudioState]),
        ),
      )
    }

    // ---------------------------------------------------------------- intro

    function hostDialogIsVisible() {
      return Array.from(document.querySelectorAll('dialog[open]:not(.ef-modal), [aria-modal="true"]:not(.ef-modal)'))
        .some((element) => element.getClientRects().length > 0)
    }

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
        if (document.querySelector(HOST_BOOT_SELECTOR)) { close(); return }
        popup.showModal()
        const intro = mountVideoIntro(host.current, {
          playVideo: current.introVideoEnabled,
          allowInteraction: current.introInteractionEnabled,
          cast: INTRO_CAST,
          art: media('img/stage-desktop.png'),
          targets: INTRO_VIDEO_TARGETS,
          clip: media('intro/opening.mp4'),
          color: media('intro/color.webp'),
          chapters: META,
          language: () => state.language,
          previous: () => state.chapter,
          canEnter: () => !state.introWaiting,
          copy: () => COPY[state.language],
          waitLimitMs: INTRO_WAIT_LIMIT_MS,
          onChoose: (chapter) => { void selectChapter(chapter, { preloadCover: false }) },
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

      useLayoutEffect(() => { playback.current?.sync() }, [current.introWaiting, current.language])

      if (!current.introChapter) return null
      return h('dialog', {
        ref: dialog, className: 'ef-modal ef-modal-intro', lang: current.language, role: 'dialog',
        'aria-label': text.introTitle, 'aria-modal': true,
        onCancel: (event) => { event.preventDefault() },
        onKeyDown: (event) => {
          if (event.key === 'Escape' || playback.current?.handleKey(event)) {
            event.preventDefault()
            event.stopPropagation()
          }
        },
      }, h('div', {
        ref: host, className: 'ef-encore', tabIndex: -1, 'data-phase': 'loading',
      }))
    }

    __CLIENT_RUNTIME__

    // ---------------------------------------------------------------- apply

    function RetireLegacyChapterTab({ useTabInfo }) {
      const { tab: { actions } } = useTabInfo()
      // NEXT persists native tabs per session. Close the old occurrence through
      // its own handle when that session mounts, leaving every other tab intact.
      useEffect(() => { actions.close() }, [actions])
      return null
    }

    function afterHostBoot(run) {
      if (!document.querySelector(HOST_BOOT_SELECTOR)) { run(); return }
      const observer = new MutationObserver(() => {
        if (document.querySelector(HOST_BOOT_SELECTOR)) return
        observer.disconnect()
        run()
      })
      observer.observe(document.body, { childList: true, subtree: true })
      return () => observer.disconnect()
    }

    function limitSessionTitleScroll() {
      const selector = '[data-slot="sidebar"]:has([class$="_brandIdentity"]) [role="treeitem"][data-row-key^="session:"][aria-selected]'
      const onPointerTransition = (event) => {
        const leaving = event.type === 'pointerout'
        const next = leaving ? event.relatedTarget : event.target
        const previous = leaving ? event.target : event.relatedTarget
        const row = next instanceof Element && next.closest(selector)
        if (!row || event.pointerType === 'touch') return
        if (previous instanceof Node && row.contains(previous)) return

        const title = row.querySelector(':scope > span[class$="_title"]')
        if (!title || Object.hasOwn(title, 'scrollWidth')) return
        const travel = row.ariaSelected === 'true' ? 0 : 18
        const width = title.clientWidth + travel
        if (title.scrollWidth <= width) return

        // NEXT can dispatch row entry from either side of the pointer transition.
        // Cap its one geometry read, then restore the native property after dispatch.
        Object.defineProperty(title, 'scrollWidth', { configurable: true, value: width })
        setTimeout(() => { delete title.scrollWidth }, 0)
      }
      document.addEventListener('pointerover', onPointerTransition, true)
      document.addEventListener('pointerout', onPointerTransition, true)
      return () => {
        document.removeEventListener('pointerover', onPointerTransition, true)
        document.removeEventListener('pointerout', onPointerTransition, true)
      }
    }

    function apply(ctx) {
      ctx.effect(() => {
        const sync = () => {
          const language = hostLanguage(ctx.locale)
          if (language !== state.language) patch({ language })
        }
        sync()
        return ctx.locale.subscribe(sync)
      })

      ctx.effect(() => {
        let removeTheme
        const stopWaiting = afterHostBoot(() => {
          const sheet = document.createElement('style')
          sheet.dataset.plugin = PKG
          const images = {
            'stage-desktop': 'stage-desktop.png',
            'stage-mobile': 'stage-mobile.png',
            'record-dark': 'record-texture.png',
            'record-light': 'record-texture-light.png',
          }
          const assets = Object.entries(images).map(([key, file]) => `--ef-${key}:url(${JSON.stringify(media('img/' + file))})`)
          sheet.textContent = `body.ef-active{${assets.join(';')}}\n` + STYLES.replaceAll('__EF_MEDIA_ROOT__', mediaRoot.href)
          const resetTokens = ctx.theme.overrideTokens(PKG, TOKENS)
          document.head.appendChild(sheet)
          document.body.classList.add('ef-active')
          const removeTitleScrollLimit = limitSessionTitleScroll()
          removeTheme = () => {
            removeTitleScrollLimit()
            sheet.remove()
            document.body.classList.remove('ef-active')
            resetTokens()
          }
        })
        return () => {
          stopWaiting?.()
          removeTheme?.()
        }
      })

      ctx.effect(() => ctx.sidebarRightTabs.register({
        id: PKG,
        kind: LEGACY_TAB_KIND,
        title: () => COPY[hostLanguage(ctx.locale)].open,
        canOpen: () => false,
        priority: 'extension',
      }))

      ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
        { name: 'sidebar.right.pane.tab', key: PKG },
        RetireLegacyChapterTab,
      ))

      ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register(
        { name: 'conversation.session.header.utilities', id: PKG + '-controls', order: 100 },
        HeaderControls,
      ))

      ctx.slots.inject('conversation.input.right', () => ctx.slots.register(
        {
          name: 'conversation.input.right', id: PKG + '-spectrum', order: 100,
          inject: (sessionId) => {
            const session = sessionId && ctx.get?.('sessions')?.scope?.(sessionId)
            return { triggerController: session ? ctx.get?.('inputTriggers')?.sessionOf?.(session) : undefined }
          },
        },
        ComposerSpectrumSeat,
      ))

      ctx.slots.inject('settings.section', () => ctx.slots.register(
        { name: 'settings.section', id: PKG, order: 120, label: () => COPY[hostLanguage(ctx.locale)].settings },
        SettingsSection,
      ))

      ctx.slots.inject('shell.overlay', () => ctx.slots.register(
        { name: 'shell.overlay', id: PKG + '-overlay', order: 60 },
        Overlays,
      ))

      ctx.effect(() => {
        const endSharedAudio = () => stopSystemAudio()
        window.addEventListener?.('pagehide', endSharedAudio)
        return () => {
          window.removeEventListener?.('pagehide', endSharedAudio)
          selectionRequest++
          stopSystemAudio()
          stopPlayback()
          disposeThemeAnalysis()
          if (audio) {
            audio.removeAttribute('src')
            audio.load()
            audio = undefined
          }
          for (const url of localTracks.values()) URL.revokeObjectURL(url)
          localTracks.clear()
          covers.clear()
          patch({ sheet: false, introChapter: null, introWaiting: false, audioError: false, coverError: false })
        }
      })
    }

    // The home header has no list slot in either host. These two owned nodes
    // are siblings of native content and never change its React component tree.
    const conversationSelector = '[data-conversation-content][data-content-phase]'

    function findConversation() {
      for (const content of document.querySelectorAll(conversationSelector)) {
        const leading = content.parentElement?.querySelector('[data-conversation-header-leading]')
        const header = leading?.closest('header')
        if (header) return { content, header }
      }
      return null
    }

    function useConversationSeats() {
      const [seats, setSeats] = useState(null)

      useEffect(() => {
        let previous = null
        let frame = 0
        const scope = document.querySelector('[data-shell-overlay]')?.parentElement || document.body
        function sync() {
          frame = 0
          const conversation = findConversation()
          if (conversation?.content.dataset.contentPhase !== 'hero') {
            if (previous) setSeats(null)
            previous?.brand.remove()
            previous?.utility.remove()
            previous = null
            return
          }
          if (previous?.header === conversation.header && previous.brand.parentElement === conversation.content) return
          previous?.brand.remove()
          previous?.utility.remove()
          const brand = document.createElement('div')
          brand.className = 'ef-home-brand'
          const utility = document.createElement('div')
          utility.className = 'ef-home-utility'
          conversation.content.prepend(brand)
          conversation.header.append(utility)
          previous = { ...conversation, brand, utility }
          setSeats(previous)
        }
        const observer = new MutationObserver((records) => {
          const hasNewSurface = records.some((record) => record.type === 'attributes' ||
            [...record.addedNodes, ...record.removedNodes].some((node) => node instanceof Element &&
              (node.matches(conversationSelector) || node.querySelector(conversationSelector))))
          if (hasNewSurface && !frame) frame = requestAnimationFrame(sync)
        })
        observer.observe(scope, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-content-phase'] })
        sync()
        return () => { observer.disconnect(); cancelAnimationFrame(frame); previous?.brand.remove(); previous?.utility.remove() }
      }, [])

      return seats
    }

    let launchChecked = false
    function useLaunchIntro() {
      useLayoutEffect(() => {
        if (launchChecked) return
        try {
          if (sessionStorage.getItem(START_KEY)) return
        } catch {}
        const controller = new AbortController()
        const guard = { capture: true, signal: controller.signal }
        let deadline
        let opened = false
        let timer
        function rememberWindow() {
          launchChecked = true
          try { sessionStorage.setItem(START_KEY, '1') } catch {}
          controller.abort()
        }
        function stop() {
          clearTimeout(timer)
          controller.abort()
        }
        function skipLaunch() {
          rememberWindow()
          stop()
        }
        if (!hasIntro(state)) {
          skipLaunch()
          return
        }
        function check() {
          const phase = findConversation()?.content.dataset.contentPhase
          const booting = Boolean(document.querySelector(HOST_BOOT_SELECTOR))
          const ready = !booting && (phase === 'hero' || phase === 'active')
          const field = document.activeElement?.closest('input, textarea, [contenteditable="true"]')
          const hostDialog = hostDialogIsVisible()
          if (!opened && hostDialog) { skipLaunch(); return }
          if (opened) {
            if (!state.introChapter) { stop(); return }
            if (hostDialog || booting) {
              patch({ introChapter: null, introWaiting: false })
              stop()
              return
            }
            const waiting = !ready
            if (state.introWaiting !== waiting) patch({ introWaiting: waiting })
          } else if (document.visibilityState === 'visible' && ready &&
            (!field || field.closest('[data-composer-seat]')) && !state.sheet && !state.introChapter) {
            opened = true
            rememberWindow()
            introTrigger = document.activeElement
            patch({ introChapter: state.chapter, introWaiting: false })
          }
          if (performance.now() >= deadline) {
            if (opened && state.introWaiting) patch({ introChapter: null, introWaiting: false })
            skipLaunch()
            return
          }
          timer = setTimeout(check, 120)
        }
        const stopWaiting = afterHostBoot(() => {
          deadline = performance.now() + INTRO_WAIT_LIMIT_MS
          window.addEventListener('pointerdown', skipLaunch, guard)
          window.addEventListener('keydown', (event) => { if (event.key !== 'Escape') skipLaunch() }, guard)
          check()
        })
        return () => { stopWaiting?.(); stop() }
      }, [])
    }

    function Sheet() {
      const current = useStore()
      const dialog = useRef(null)
      const close = () => patch({ sheet: false })
      useLayoutEffect(() => {
        if (!current.sheet) return
        const popup = dialog.current
        const trigger = drawerTrigger
        popup.showModal()
        return () => { popup.close(); restoreDialogFocus(trigger, popup) }
      }, [current.sheet])
      useModalLayer(dialog, current.sheet, close)
      if (!current.sheet) return null
      return h('dialog', {
        id: DRAWER_ID, ref: dialog, className: 'ef-modal ef-modal-sheet', role: 'dialog', lang: current.language,
        'aria-labelledby': DRAWER_ID + '-title', 'aria-modal': true,
        onCancel: (event) => { event.preventDefault(); close() },
        onClick: (event) => { if (event.target === event.currentTarget) close() },
      }, h('div', { className: 'ef-sheet' }, h(ChapterPanel, { onClose: close })))
    }

    function Overlays() {
      const seats = useConversationSeats()
      const current = useStore()
      const text = COPY[current.language]
      useLaunchIntro()
      return h(React.Fragment, null,
        seats && createPortal(h(React.Fragment, null,
          h('span', { lang: 'en' }, 'ARKNIGHTS: ENDFIELD'),
          h('strong', { lang: current.language }, text.eventName),
          h('small', { lang: current.language }, text.eventTitle),
        ), seats.brand),
        seats && createPortal(h(HeaderControls), seats.utility),
        h(Sheet), h(IntroOverlay),
      )
    }

    return { name: 'endfield-echoes', inject: ['theme', 'locale', 'slots', 'sidebarRightTabs'], apply }
  },
})
} catch (error) {
  if (!String(error?.message).includes('duplicate factory registration')) throw error
}
