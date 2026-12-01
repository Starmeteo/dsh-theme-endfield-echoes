import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const npm = process.env.npm_execpath
if (!npm) throw new Error('Run this check with npm run check:pack.')

const cwd = fileURLToPath(new URL('../', import.meta.url))
const [bundle] = JSON.parse(execFileSync(process.execPath, [npm, 'pack', '--dry-run', '--ignore-scripts', '--json'], {
  cwd,
  encoding: 'utf8',
}))
const chapters = JSON.parse(readFileSync(new URL('../src/chapters.json', import.meta.url), 'utf8'))
const chapterMedia = ['cover', 'card', 'idle', 'emblem', 'emblemIdle', 'audio']
const required = [
  'client.js',
  'index.js',
  'src/system-audio-server.js',
  'native/system-spectrum-win32-x64.exe',
  'cordis.patch.yml',
  'assets/img/brand-orbit.png',
  'assets/img/workspace-orbit.png',
  'assets/img/workspace-nameplate.png',
  'assets/img/workspace-track.png',
  'assets/img/session-track.png',
  'assets/img/session-track-selected.png',
  'assets/fonts/HarmonyOS-Sans-SC-Bold.woff2',
  'assets/fonts/HarmonyOS-Sans-LICENSE.txt',
  'assets/intro/opening.mp4',
  'assets/intro/color.webp',
  'assets/img/stage-desktop.png',
  'assets/img/stage-mobile.png',
  'assets/img/record-texture.png',
  'assets/img/record-texture-light.png',
  ...chapters.order.flatMap(id => chapterMedia.map(key => `assets/${chapters.items[id][key]}`)),
]
const missing = required.filter(path => !bundle.files.some(file => file.path === path && file.size > 0))
if (missing.length) throw new Error(`Package is missing required files: ${missing.join(', ')}`)

console.log(`Verified ${bundle.name}@${bundle.version} package contents, including sidebar artwork, opening assets, and the Windows audio helper.`)
