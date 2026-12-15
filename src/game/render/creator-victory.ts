import type { SpriteAtlas } from '../assets/atlas'
import type { LoopAnimation } from '../fighters/types'

type Paint = CanvasRenderingContext2D

// Frame 5 (288 x 398) contains six painted bolts. Follow the transparent
// channels between them and the sleeves, waist and legs in atlas coordinates.
const silhouette = [
  0, 0, 288, 0, 288, 200, 257, 200, 251, 220, 238, 235, 219, 245,
  204, 249, 195, 257, 197, 264, 202, 273, 206, 286, 220, 301, 232, 317,
  243, 334, 288, 342, 288, 398, 0, 398, 0, 342, 38, 334, 56, 319,
  70, 303, 82, 290, 88, 273, 94, 256, 80, 245, 63, 238, 57, 230,
  39, 220, 32, 200, 0, 200,
]

function burst(c: Paint, progress: number) {
  for (let side = -1; side <= 1; side += 2) {
    for (let ray = -1; ray <= 1; ray++) {
      const t = (progress - (ray + 1) * .06) / .88
      if (t <= 0 || t >= 1) continue
      const pulse = Math.sin(Math.PI * t)
      const flicker = Math.sin(t * 19 + ray * 3 + side)
      const length = (ray === 0 ? 105 : 85) * Math.min(1, t * 5, (1 - t) * 2)
      c.save()
      c.globalAlpha *= Math.min(1, pulse * 2)
      c.scale(side, 1)
      c.translate(56, -130 + ray * 9)
      c.rotate(ray * .53 - .12 + flicker * .07)
      c.translate(t * t * 65, 0)
      c.scale(length / 100, (.58 + pulse * .55) * (1 + flicker * .12))
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(59, -14)
      c.lineTo(50, -3)
      c.lineTo(100, -8)
      c.lineTo(37, 14)
      c.lineTo(45, 3)
      c.closePath()
      c.lineJoin = 'round'
      c.lineWidth = 3
      c.strokeStyle = '#b55309'
      c.stroke()
      c.fillStyle = '#ffc719'
      c.fill()
      c.beginPath()
      c.moveTo(10, 0)
      c.lineTo(53, -9)
      c.lineTo(44, 1)
      c.lineTo(88, -5)
      c.lineTo(43, 9)
      c.lineTo(50, -1)
      c.fillStyle = '#fffed4'
      c.fill()
      c.restore()
    }
  }
}

/** Shared victory timeline for the arena, fighter selection and results. Origin at the feet. */
export function drawCreatorVictory(c: Paint, atlas: SpriteAtlas, win: LoopAnimation, tick: number, reduced: boolean) {
  const size = win.ticksPerFrame
  const last = win.frames.length - 1
  const step = reduced ? last : Math.min(last, Math.floor(tick / size))
  const index = win.frames[step]!
  const fr = atlas.rows[win.row - 1]?.[index]
  if (!fr) return
  const { x, y, w, h, ax, ay } = fr
  c.save()
  if (index === 5) {
    const t = (tick / size - win.frames.indexOf(5)) / 2
    c.scale(1, 1 + .036 * Math.sin(t * Math.PI * 2) * (1 - t))
    c.save()
    c.translate(-ax, -ay)
    c.beginPath()
    for (let i = 0; i < silhouette.length; i += 2) c.lineTo(silhouette[i]!, silhouette[i + 1]!)
    c.closePath()
    c.clip()
    c.drawImage(atlas.image, x, y, w, h, 0, 0, w, h)
    c.restore()
    burst(c, t)
  } else if (step === last && !reduced) {
    // Split under the beard, overlapping the collar so the nod never exposes a gap.
    const age = tick - last * size
    const breath = Math.sin(age * .073)
    const nod = Math.sin(age * .21) * Math.exp(-age * .06)
    c.scale(1, 1 + breath * .013 - nod * .026)
    c.drawImage(atlas.image, x, y + 194, w, h - 194, -ax, 194 - ay, w, h - 194)
    c.translate(2 * breath, 200 - ay + nod * 4)
    c.rotate(.035 * Math.sin(age * .061) - nod * .08)
    c.drawImage(atlas.image, x, y, w, 202, -ax, -200, w, 202)
  } else {
    c.drawImage(atlas.image, x, y, w, h, -ax, -ay, w, h)
  }
  c.restore()
}
