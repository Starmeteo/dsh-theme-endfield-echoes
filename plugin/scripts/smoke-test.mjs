// Headless smoke test: executes the built client bundle with stub browser
// globals, then runs the plugin's apply against a stub Cordis context and
// renders every registered component once. It catches module-scope errors,
// registration-shape mistakes and component crashes before a real page does.
//   node scripts/smoke-test.mjs
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')

// --- browser stubs -------------------------------------------------------
const listeners = new Map()
const bodyClasses = new Set()
let hostBoot = true
let notifyBootMutation
const preferenceStore = new Map()
globalThis.window = globalThis
globalThis.localStorage = {
  getItem: (key) => preferenceStore.get(key) ?? null,
  setItem: (key, value) => preferenceStore.set(key, value),
}
globalThis.matchMedia = () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })
globalThis.requestAnimationFrame = () => 0
globalThis.cancelAnimationFrame = () => {}
globalThis.performance = globalThis.performance ?? { now: () => 0 }
globalThis.document = {
  documentElement: { lang: 'zh-CN', hasAttribute: () => false },
  body: { classList: { add: (name) => bodyClasses.add(name), remove: (name) => bodyClasses.delete(name) } },
  baseURI: 'http://localhost/',
  head: { appendChild: () => {}, removeChild: () => {} },
  createElement: () => ({
    style: {},
    dataset: {},
    setAttribute: () => {},
    append: () => {},
    appendChild: () => {},
    querySelector: () => null,
    remove: () => {},
    getContext: () => null,
    replaceChildren: () => {},
    cloneNode: () => ({ classList: { add() {} }, style: {} }),
  }),
  querySelector: (selector) => selector === '[data-dsh-boot]' && hostBoot ? {} : null,
  addEventListener: (name, fn) => listeners.set(name, fn),
  removeEventListener: () => {},
  activeElement: null,
}
globalThis.MutationObserver = class {
  constructor(callback) { this.callback = callback }
  observe() { notifyBootMutation = this.callback }
  disconnect() { notifyBootMutation = undefined }
}
globalThis.Audio = class {
  constructor() { this.volume = 1; this.dataset = {} }
  addEventListener() {}
  play() { return Promise.resolve() }
  pause() {}
  load() {}
  removeAttribute() {}
}

// --- module loader stub --------------------------------------------------
let registration
globalThis.__ModuleLoader__ = {
  load: (entry) => { registration = entry },
}

// --- React stub -----------------------------------------------------------
const element = (type, props, ...children) => ({ type, props: { ...props, children } })
const react = {
  createElement: element,
  Fragment: 'Fragment',
  useId: () => 'smoke-settings',
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect: () => {},
  useLayoutEffect: () => {},
  useRef: (initial) => ({ current: initial ?? null }),
  useSyncExternalStore: (subscribe, get) => get(),
}
const requireStub = (name) => {
  if (name === 'react') return react
  if (name === 'react-dom') return { createPortal: element }
  if (name === '@deepseek-ai/dsh-client-ui-primitives') return { useModalLayer: () => {} }
  throw new Error('unexpected require: ' + name)
}
requireStub.asset = (path) => path

// --- run ------------------------------------------------------------------
await import(new URL('../client.js', import.meta.url).href)
if (registration === undefined) throw new Error('bundle did not call __ModuleLoader__.load')
if (!/^[a-z0-9][a-z0-9._-]*$/.test(registration.id)) throw new Error('registration id is not a bare package name: ' + JSON.stringify(registration.id))

const mod = registration.factory(requireStub)
if (typeof mod.apply !== 'function') throw new Error('plugin exports no apply')

const effects = []
const registrations = []
const tokens = []
const tabTypes = []
let activeLanguage = 'en'
let languageChanged
const ctx = {
  effect: (fn) => { effects.push(fn) },
  locale: {
    getSnapshot: () => ({ active: activeLanguage }),
    subscribe: (listener) => { languageChanged = listener; return () => { languageChanged = undefined } },
  },
  theme: { overrideTokens: (sourceId, value) => { tokens.push({ sourceId, value }); return () => {} } },
  slots: {
    inject: (key, callback) => { callback() },
    register: (options, component) => { registrations.push({ options, component }); return () => {} },
  },
  sidebarRightTabs: { register: (definition) => { tabTypes.push(definition); return () => {} } },
}

mod.apply(ctx)

// Effects run lazily in Cordis. The native loader must keep its own colors.
const disposers = effects.map((effect) => effect())
if (tokens.length || bodyClasses.has('ef-active')) throw new Error('theme changed the native loader')
if (!notifyBootMutation) throw new Error('plugin did not wait for the native loader')
hostBoot = false
notifyBootMutation()

if (tokens.length !== 1) throw new Error('expected one token override, got ' + tokens.length)
if (!bodyClasses.has('ef-active')) throw new Error('theme did not activate after the native loader')
const values = Object.entries(tokens[0].value)
if (!tokens[0].value['--dsw-alias-bg-base'] || !tokens[0].value['--ef-paper']) throw new Error('host or theme palette missing')
for (const [name, pair] of values) {
  if (typeof pair.light !== 'string' || typeof pair.dark !== 'string') throw new Error('token ' + name + ' is not a { light, dark } pair')
}
if (tabTypes.length !== 1 || tabTypes[0].kind !== 'chapters' || tabTypes[0].canOpen()) {
  throw new Error('the legacy chapter tab must be recognized and unavailable to open')
}

const wanted = [
  'conversation.session.header.utilities',
  'conversation.input.right',
  'settings.section',
  'shell.overlay',
  'sidebar.right.pane.tab',
]
for (const name of wanted) {
  if (!registrations.some((entry) => entry.options.name === name)) throw new Error('missing registration: ' + name)
}

// Render each component once with the props its slot supplies.
for (const { options, component } of registrations) {
  const props = options.name === 'sidebar.right.pane.tab'
    ? { useTabInfo: () => ({ tab: { actions: { close() {} } } }) }
    : {}
  const tree = typeof component === 'function' ? component(props) : null
  if (tree === undefined) throw new Error('component returned undefined: ' + options.name)
}

// Exercise real registered settings and their storage across fresh plugin loads.
const preferenceKey = 'dsh-endfield-echoes'
function loadSettings() {
  let settings
  registration.factory(requireStub).apply({
    ...ctx, effect: () => {},
    slots: { ...ctx.slots, register: ({ name }, component) => { if (name === 'settings.section') settings = component } },
  })
  return () => {
    const nodes = []
    function visit(node) {
      if (!node?.props) return
      nodes.push(node)
      node.props.children.forEach(visit)
    }
    visit(settings({}))
    return {
      switches: nodes.filter(node => node.props.role === 'switch').map(node => node.props),
      preview: nodes.find(node => node.type === 'button').props,
      mode: nodes.find(node => node.props.role === 'status').props.children[0],
    }
  }
}
for (const [saved, expected] of [
  [null, [true, true]],
  [{ introEnabled: false }, [false, false]],
  [{ intro: { enabled: false } }, [false, false]],
  [{ intro: false }, [true, true]],
  [{ introEnabled: false, introVideoEnabled: true }, [true, false]],
]) {
  preferenceStore.set(preferenceKey, JSON.stringify(saved))
  const switches = loadSettings()().switches
  assert.deepEqual(switches.map(input => input.checked), [...expected, false])
  assert.equal(switches[2].disabled, true)
}
preferenceStore.set(preferenceKey, JSON.stringify({ chapter: 'life', volume: .42, introEnabled: false }))
const settings = loadSettings()
for (const [video, interaction, summary] of [
  [true, true, '视频结束后进入人物选择。'], [true, false, '视频结束后直接进入工作台。'],
  [false, true, '直接显示五人剪影，等待选择。'], [false, false, '开场已关闭。开启任意一项即可预演。'],
]) {
  const [film, choice] = settings().switches
  film.onChange({ target: { checked: video } })
  choice.onChange({ target: { checked: interaction } })
  const restored = loadSettings()()
  assert.deepEqual(restored.switches.map(input => input.checked), [video, interaction, false])
  assert.equal(restored.preview.disabled, !video && !interaction)
  assert.equal(restored.mode, summary)
  assert.deepEqual(JSON.parse(preferenceStore.get(preferenceKey)), {
    chapter: 'life', volume: .42, introVideoEnabled: video, introInteractionEnabled: interaction,
  })
}

const header = registrations.find(({ options }) => options.name === 'conversation.session.header.utilities').component
const chapterButton = () => header().props.children[0]
if (chapterButton().props['aria-label'] !== 'Chapters') throw new Error('startup language must follow the host instead of the document')
activeLanguage = 'zh'
languageChanged()
if (chapterButton().props['aria-label'] !== '篇章' || tabTypes[0].title() !== '篇章') {
  throw new Error('chapter entry must follow a host language change')
}
chapterButton().props.onClick({ currentTarget: {} })
if (chapterButton().props['aria-expanded'] !== true) throw new Error('chapter entry did not open the drawer')
for (const dispose of disposers.reverse()) dispose?.()
if (bodyClasses.has('ef-active')) throw new Error('theme class survived disposal')

console.log('smoke test passed:', {
  tokens: values.length,
  registrations: registrations.map((entry) => entry.options.name),
  tab: tabTypes[0],
})
