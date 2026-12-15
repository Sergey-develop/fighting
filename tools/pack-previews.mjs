// Pack idle poses from existing atlas frames into equal-sized, foot-aligned cells.
// Run from the repository root with FFmpeg on PATH, or supply the executable as argument 1.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'

const root = 'public/assets/fighters'
const output = 'src/game/assets/previews'
mkdirSync(output, { recursive: true })
for (const id of readdirSync(root)) {
  const dir = root + '/' + id
  const atlas = JSON.parse(readFileSync(dir + '/atlas.json', 'utf8'))
  const poses = atlas.rows[0].slice(0, 2)
  const w = 2 * Math.ceil(Math.max(...poses.map(f => Math.max(f.ax, f.w - f.ax))))
  const h = Math.max(...poses.map(f => f.h))
  const labels = poses.map((_, i) => '[cell' + i + ']').join('')
  const filters = poses.map((f, i) =>
    `[0:v]format=rgba,crop=${f.w}:${f.h}:${f.x}:${f.y}:exact=1,` +
    `pad=${w}:${h}:${Math.round(w / 2 - f.ax)}:${h - f.ay}:color=black@0[cell${i}]`)
  filters.push(labels + (poses.length > 1 ? 'hstack=inputs=' + poses.length : 'null') + '[out]')
  execFileSync(process.argv[2] || 'ffmpeg', ['-loglevel', 'error', '-y', '-i', dir + '/' + atlas.image,
    '-filter_complex', filters.join(';'), '-map', '[out]', '-frames:v', '1', '-c:v', 'libwebp',
    '-quality', '87', '-compression_level', '5', output + '/' + id + '.webp'])
}
