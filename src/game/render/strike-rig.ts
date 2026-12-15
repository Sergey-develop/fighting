import type { AtlasFrame, SpriteAtlas } from '../assets/atlas'
import type { Fighter } from '../combat/fighter'
import type { FighterDefinition } from '../fighters/types'

type Paint = CanvasRenderingContext2D
interface JointMap {
  hip: [number, number]
  knee: [number, number]
  seam: [number, string]
  body: number[]
  leg: number[]
}

// Coordinates in the original release pose. The masks exclude the painted speed marks.
// The support foot and torso stay connected. The striking leg has two independent bones.
const kicks: Record<string, JointMap> = {
  developer: {
    hip: [125, 283], knee: [200, 281], seam: [20, '#303036'],
    body: [34,0,226,0,210,239,144,261,123,338,111,426,51,426,66,396,76,293,26,271,26,211],
    leg: [111,278,162,258,245,258,299,236,306,256,299,301,286,319,246,312,122,307],
  },
  host: {
    hip: [133, 302], knee: [195, 295], seam: [19, '#303139'],
    body: [0,0,212,0,212,240,161,281,155,323,136,380,135,437,77,437,91,397,95,330,76,328,80,303,50,290,48,214,0,186],
    leg: [129,291,174,273,243,272,278,251,292,257,281,298,264,322,227,320,135,326],
  },
  tech: {
    hip: [137, 277], knee: [212, 260], seam: [21, '#204a9a'],
    body: [0,0,188,0,188,151,203,217,198,239,147,270,205,329,199,413,90,413,113,313,22,260],
    leg: [124,264,263,225,314,200,322,210,312,249,299,270,246,278,147,297],
  },
  producer: {
    hip: [123, 266], knee: [185, 241], seam: [18, '#e2c9b9'],
    body: [0,0,161,0,156,163,168,216,139,245,151,277,187,317,178,415,19,415,14,203],
    leg: [95,259,109,245,218,200,257,173,277,181,281,206,270,253,235,255,124,291,96,284],
  },
  client: {
    hip: [151, 268], knee: [229, 244], seam: [20, '#302631'],
    body: [0,0,220,0,220,168,210,231,168,258,174,293,212,326,183,401,0,401],
    leg: [137,258,209,235,313,205,344,185,359,189,356,232,320,255,306,266,244,259,158,292],
  },
  creator: {
    hip: [129, 281], knee: [215, 260], seam: [23, '#332d31'],
    body: [0,0,192,0,191,154,230,206,218,236,137,264,146,304,182,335,163,432,0,432],
    leg: [116,273,210,244,282,215,320,182,342,184,342,220,321,277,251,289,135,307],
  },
  helper: {
    hip: [129, 300], knee: [211, 272], seam: [24, '#232128'],
    body: [0,0,204,0,186,202,199,248,144,280,167,314,207,359,199,460,0,460],
    leg: [97,299,116,279,179,252,282,224,319,197,344,201,323,275,312,287,278,297,138,327,105,322],
  },
  catering: {
    hip: [150, 272], knee: [218, 243], seam: [19, '#ffe6d8'],
    body: [0,0,196,0,192,191,213,218,148,272,200,315,200,411,0,411],
    leg: [130,271,174,240,261,210,303,185,319,191,310,241,300,256,275,253,157,301],
  },
  director: {
    hip: [127, 274], knee: [190, 252], seam: [17, '#242328'],
    body: [0,0,157,0,150,173,188,213,177,232,128,255,156,293,188,333,182,419,0,419],
    leg: [99,273,117,256,231,217,258,193,281,194,284,229,269,270,229,266,137,301,109,296],
  },
}

// Shoulder, elbow, sleeve centreline, half-width, fabric.
const punches: Record<string, [number, number, number, number, string]> = {
  developer: [131, 175, 212, 15, '#efa516'], host: [145, 195, 235, 16, '#36383f'],
  tech: [148, 198, 228, 15, '#e99668'], producer: [153, 207, 200, 18, '#efdfcd'],
  client: [150, 196, 226, 15, '#312531'], creator: [165, 221, 225, 17, '#322831'],
  helper: [166, 218, 220, 16, '#28232a'], catering: [143, 191, 237, 17, '#ef748e'],
  director: [153, 213, 218, 17, '#28262b'], boss: [342, 441, 206, 35, '#332936'],
}

interface Chain {
  pose: AtlasFrame
  base: HTMLCanvasElement
  upper: HTMLCanvasElement
  lower: HTMLCanvasElement
  x: number
  y: number
  dx: number
  dy: number
  seam: [number, string]
}
interface Rig { kick?: Chain; light?: Chain; heavy?: Chain; caseFile?: HTMLCanvasElement; prop?: HTMLCanvasElement }
const rigs = new WeakMap<SpriteAtlas, Rig>()

function layer(atlas: SpriteAtlas, fr: AtlasFrame, polygon: number[], left = 0, right = fr.w) {
  const image = document.createElement('canvas')
  image.width = fr.w
  image.height = fr.h
  const c = image.getContext('2d')!
  c.beginPath()
  for (let i = 0; i < polygon.length; i += 2) c.lineTo(polygon[i]!, polygon[i + 1]!)
  c.closePath()
  c.clip()
  c.drawImage(atlas.image, fr.x + left, fr.y, right - left, fr.h, left, 0, right - left, fr.h)
  return image
}

/** Build only the two selected characters' limbs during the countdown. */
export function prepareRig(def: FighterDefinition, atlas: SpriteAtlas) {
  const ready = rigs.get(atlas)
  if (ready) return ready
  const rig: Rig = {}
  const k = kicks[def.id]
  const pose = atlas.rows[3]?.[3]
  if (pose && k) {
    const [x,y] = k.hip
    const [kx,ky] = k.knee
    rig.kick = { pose, x, y, dx: kx - x, dy: ky - y, seam: k.seam,
      base: layer(atlas, pose, k.body),
      upper: layer(atlas, pose, k.leg, 0, kx + 5),
      lower: layer(atlas, pose, k.leg, kx - 5) }
  }
  const p = punches[def.id]
  const jab = def.attacks.light.animation
  const fr = atlas.rows[jab.row - 1]?.[jab.active[0]!]
  if (fr && p) {
    const [x, elbow, y, r, color] = p
    const body = [0,0,x+72,0,x+38,y-r-42,x+6,y-r,x+4,y+r,x-5,y+r+12,fr.w,y+r+60,fr.w,fr.h,0,fr.h]
    const arm = [x-7,y-r-5,x+20,y-r-3,fr.w,y-r-2,fr.w,y+r+4,x-7,y+r+4]
    rig.light = { pose: fr, x, y, dx: elbow - x, dy: 0, seam: [r, color],
      base: layer(atlas, fr, body),
      upper: layer(atlas, fr, arm, 0, elbow + 5),
      lower: layer(atlas, fr, arm, elbow - 5) }
  }
  const file = atlas.rows[3]?.[1]
  if (def.id === 'boss' && file) {
    rig.caseFile = layer(atlas, file, [372,227,478,164,509,191,509,286,404,322])
    rig.kick = rig.light
  }
  const laptop = atlas.rows[5]?.[3]
  const mic = atlas.rows[5]?.[4]
  if (def.id === 'producer' && laptop) {
    rig.heavy = rig.light
    rig.prop = layer(atlas, laptop, [184,248,200,151,335,116,338,126,314,220])
  }
  if (def.id === 'host' && mic) {
    rig.heavy = rig.light
    rig.prop = layer(atlas, mic, [262,227,290,220,304,207,323,212,325,239,307,246,288,239,264,240])
  }
  rigs.set(atlas, rig)
  return rig
}

const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v))
  return t * t * (3 - 2 * t)
}

/** The impact pose is reached at the start of the active hitbox, even in the air. */
export function strikePose(f: Fighter, alpha: number) {
  const a = f.attack!
  const t = f.stateFrame + (f.hitstop ? 0 : alpha)
  const wind = t / a.startupFrames
  const reset = (t - a.startupFrames - a.activeFrames) / a.recoveryFrames
  const lift = smooth(wind / .57) * (1 - smooth((reset - .38) / .62))
  const extend = smooth((wind - .48) / .52) * (1 - smooth(reset / .59))
  const flex = lift - extend
  const recoil = f.hitstop ? Math.sin(Math.PI * (f.hitstop - alpha) / a.hitstop) : 0
  const kick = a.kind === 'kick'
  if (kick && f.def.id === 'boss') {
    return { upper: .68 * (1 - lift) - .92 * flex + .23 * extend,
      lower: -.4 * (1 - lift) - 1.45 * flex + .49 * extend, lean: -.12 * flex + .09 * extend, extend }
  }
  if (a.kind === 'heavy') {
    const swing = f.def.id === 'producer' ? -1 : 1
    return { upper: .64 * (1 - lift) + swing * .52 * flex - .11 * recoil,
      lower: -.85 * (1 - lift) - 1.52 * flex + .09 * recoil, lean: -.15 * flex + .11 * extend, extend }
  }
  const upper = kick ? .68 * (1 - lift) - .36 * flex - .06 * recoil : .79 * (1 - extend) + .29 * flex
  const lower = kick ? 1.28 * (1 - extend) + .46 * flex + .07 * recoil : -1.14 * (1 - extend) + .08 * recoil
  return { upper, lower, lean: kick ? .045 * (1 - extend) - .04 * flex : -.07 * flex + .057 * extend, extend }
}

export function drawStrike(c: Paint, f: Fighter, atlas: SpriteAtlas, x: number, y: number, alpha: number) {
  const kind = f.attack?.kind
  if (kind !== 'kick' && kind !== 'light' && kind !== 'heavy') return false
  const rig = rigs.get(atlas)
  const chain = rig?.[kind]
  if (!rig || !chain) return false
  const { pose, base, upper, lower, dx, dy, seam } = chain
  const angles = strikePose(f, alpha)
  const scale = f.def.spriteScale
  c.save()
  c.translate(x, y)
  c.scale(f.facing * scale, scale)
  const caseFile = kind === 'kick' && rig.caseFile
  const planted = pose.h - pose.ay
  const correction = kind !== 'kick' || caseFile ? Math.abs(Math.sin(angles.lean)) * pose.w * .38 : 0
  c.translate(0, -planted - correction)
  c.rotate(angles.lean)
  c.translate(-pose.ax, -pose.ay)
  c.drawImage(base, 0, 0)
  c.translate(chain.x, chain.y)
  c.rotate(angles.upper)
  c.drawImage(upper, -chain.x, -chain.y)
  c.translate(dx, dy)
  if (Math.abs(angles.lower - angles.upper) > .09) {
    c.beginPath()
    c.arc(0, 0, seam[0] * .94, 0, Math.PI * 2)
    c.fillStyle = seam[1]
    c.fill()
  }
  c.rotate(angles.lower - angles.upper)
  const tx = pose.w - chain.x - dx - (kind !== 'kick' || caseFile ? 9 : 45)
  const ty = kind === 'kick' && !caseFile ? dy : 0
  if (angles.extend > .05) {
    c.save()
    c.translate(tx, ty)
    c.globalAlpha = angles.extend * .84
    c.rotate(caseFile ? .2 : kind === 'kick' ? -.28 : 0)
    for (let j = -1; j <= 1; j++) {
      c.fillStyle = j === 0 ? '#fffce9' : f.def.special.vfxColor ?? '#fff2a1'
      const length = (kind === 'light' ? 100 : 150) - 29 * Math.abs(j)
      const bend = caseFile ? -134 : kind === 'kick' ? 126 : 0
      c.beginPath()
      c.moveTo(20, j * 26)
      c.quadraticCurveTo(-length * .25, j * 38 + bend * .73, -length, j * 41 + bend)
      c.quadraticCurveTo(-length * .25, j * 38 + bend * .73 + 16, 20, j * 26)
      c.fill()
    }
    c.restore()
  }
  c.drawImage(lower, -chain.x - dx, -chain.y - dy)
  if (caseFile) {
    c.translate(tx - 26, 0)
    c.rotate(-.43 + angles.extend * .92)
    c.drawImage(caseFile, -395, -255)
  } else if (kind === 'heavy' && rig.prop) {
    c.translate(tx - 4, 0)
    if (f.def.id === 'producer') {
      c.rotate(.52 * (1 - angles.extend) - .1)
      c.drawImage(rig.prop, -199, -211)
    } else c.drawImage(rig.prop, -257, -233)
  }
  c.restore()
  return true
}
