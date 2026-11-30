// Downloads the five official chapter tracks from the Resonantia activity site.
// Run once at authoring time: `node scripts/fetch-audio.mjs`. The files are committed
// to assets/audio so the installed plugin plays offline; this script only documents
// and refreshes their origin.
import { createWriteStream } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { get } from 'node:https'

const here = dirname(fileURLToPath(import.meta.url))
const outDir = join(here, '..', 'assets', 'audio')

const base = 'https://web.hycdn.cn/endfield/activity/SZrxKsul0gtmYnag/resonantia/assets/audios/'
const tracks = {
  engine: 'bgm_camille.4ef467.mp3',
  mortals: 'bgm_zhuangfangyi.364709.mp3',
  self: 'bgm_perlica.b440d7.mp3',
  nature: 'bgm_laevatain.5c1672.mp3',
  life: 'bgm_chenqianyu.b1a5f3.mp3',
}

await mkdir(outDir, { recursive: true })

const download = (url, file) => new Promise((resolve, reject) => {
  get(url, response => {
    if (response.statusCode !== 200) return reject(new Error(`${url} answered ${response.statusCode}`))
    const sink = createWriteStream(file)
    response.pipe(sink)
    sink.on('finish', () => sink.close(() => resolve()))
    sink.on('error', reject)
  }).on('error', reject)
})

for (const [chapter, name] of Object.entries(tracks)) {
  const file = join(outDir, `${chapter}.mp3`)
  await download(base + name, file)
  console.log(`downloaded ${chapter}.mp3`)
}
