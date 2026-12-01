import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const npm = process.env.npm_execpath
if (!npm) throw new Error('Run this check with npm run check:pack.')

const cwd = fileURLToPath(new URL('../', import.meta.url))
const [bundle] = JSON.parse(execFileSync(process.execPath, [npm, 'pack', '--dry-run', '--ignore-scripts', '--json'], {
  cwd,
  encoding: 'utf8',
}))
const required = [
  'client.js',
  'index.js',
  'cordis.patch.yml',
  'assets/intro/opening.mp4',
  'assets/intro/color.webp',
]
const missing = required.filter(path => !bundle.files.some(file => file.path === path && file.size > 0))
if (missing.length) throw new Error(`Package is missing required files: ${missing.join(', ')}`)

console.log(`Verified ${bundle.name}@${bundle.version} package contents, including both opening assets.`)
