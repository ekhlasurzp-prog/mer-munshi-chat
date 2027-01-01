import { useEffect, useRef } from 'react'

// Random chat: a man or woman (the same as the user) walks down a street and asks people to talk.
// People say no until the server finds a partner. Then the next one says yes:
// man with woman greet with folded hands, two of the same kind hug.
type G2 = 'm' | 'f'
type Props = { searching: boolean; found: boolean; me: G2; want: G2 | 'any'; peer: G2 | null; onMet: () => void }

type Look = {
  g: G2; skin: string; hair: string; top: string; pants: string
  head?: 'short' | 'long' | 'hijab' | 'cap' | 'bun'; beard?: boolean; suit?: boolean; orna?: string
}
const HERO: Record<G2, Look> = {
  m: { g: 'm', skin: '#b97b58', hair: '#16100e', top: '#1e2744', pants: '#1a2038', head: 'short', beard: true, suit: true },
  f: { g: 'f', skin: '#c98f6c', hair: '#1b120f', top: '#2f6f8f', pants: '#24384f', head: 'long', orna: '#f2c14e' },
}
const MEN: Look[] = [
  { g: 'm', skin: '#a86d4c', hair: '#14100f', top: '#3c8f73', pants: '#3f4350', head: 'short' },
  { g: 'm', skin: '#c48a66', hair: '#2b1b12', top: '#eef1f6', pants: '#d8dde8', head: 'cap', beard: true },
  { g: 'm', skin: '#b57c5a', hair: '#56545a', top: '#b9822f', pants: '#4b3d36', head: 'short', beard: true },
  { g: 'm', skin: '#cf9a74', hair: '#1a1312', top: '#4c7fd8', pants: '#2c3348', head: 'short' },
]
const WOMEN: Look[] = [
  { g: 'f', skin: '#d29872', hair: '#2a1a12', top: '#d9645a', pants: '#3b4668', head: 'long', orna: '#f4e1c1' },
  { g: 'f', skin: '#bd8361', hair: '#17100e', top: '#6d55a8', pants: '#2f2a4a', head: 'hijab', orna: '#c9b8ea' },
  { g: 'f', skin: '#c98f6b', hair: '#20130e', top: '#2f8c86', pants: '#2b4250', head: 'bun', orna: '#f0b7a4' },
  { g: 'f', skin: '#d8a27c', hair: '#181010', top: '#8d3f63', pants: '#40293a', head: 'hijab', orna: '#efc6d6' },
]
const ASK = ['আসসালামু আলাইকুম, একটু কথা বলবেন?', 'হ্যালো! কথা বলার সময় হবে?', 'কেমন আছেন? একটু গল্প করবেন?', 'নতুন বন্ধু খুঁজছি, কথা বলবেন?', 'আপনার দিনটা কেমন গেল?', 'পাঁচ মিনিট গল্প করা যাবে?']
const NO = ['দুঃখিত, এখন ব্যস্ত', 'আজ না, ভালো থাকবেন', 'একটু তাড়া আছে', 'মাফ করবেন, এখন পারছি না', 'অন্য একদিন, কেমন?', 'পরে কথা হবে']
const BYE = ['ঠিক আছে, ভালো থাকবেন', 'আচ্ছা, ধন্যবাদ', 'কোনো সমস্যা নেই', 'আপনার দিন ভালো কাটুক']
const YES = ['হ্যাঁ, অবশ্যই!', 'ওয়ালাইকুম আসসালাম, বলুন', 'চলুন, গল্প করি!', 'জি, খুব ভালো লাগবে']
const GLAD = ['আলাপ করে ভালো লাগবে!', 'ধন্যবাদ! চলুন শুরু করি', 'অনেক খুশি হলাম!']

const W = 360, H = 270, GROUND = 242, HERO_X = 122, MEET = 66
const THIGH = 31.6, SHIN = 31.2, UPPER = 23, FORE = 22, STRIDE = 42, STANCE = 0.6

type G = CanvasRenderingContext2D
type V = [number, number]
type Pose = {
  x: number; dir: 1 | -1; look: Look; t: number; phase: number; walk: number
  hug: number; bow: number; shake: number; nod: number; wave: number; talk: boolean
}

const mix = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
const smooth = (k: number) => { const x = Math.max(0, Math.min(1, k)); return x * x * (3 - 2 * x) }
const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16)
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))
  return `rgb(${c.join(',')})`
}
// Two bones from a to target; "bend" says which way the joint points
function joint(a: V, target: V, l1: number, l2: number, bend: 1 | -1): [V, V] {
  const dx = target[0] - a[0], dy = target[1] - a[1]
  const d = Math.max(Math.abs(l1 - l2) + 0.1, Math.min(l1 + l2 - 0.1, Math.hypot(dx, dy)))
  const base = Math.atan2(dy, dx)
  const off = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)) * bend
  const k: V = [a[0] + Math.cos(base + off) * l1, a[1] + Math.sin(base + off) * l1]
  return [k, [a[0] + Math.cos(base) * d, a[1] + Math.sin(base) * d]]
}
const path = (g: G, fill: string | CanvasGradient, draw: () => void) => { g.fillStyle = fill; g.beginPath(); draw(); g.fill() }
const oval = (g: G, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) =>
  path(g, fill, () => g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2))
// A rounded, tapering piece of an arm or leg
function bone(g: G, a: V, b: V, r1: number, r2: number, color: string) {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0])
  path(g, color, () => {
    g.arc(a[0], a[1], r1, ang + Math.PI / 2, ang - Math.PI / 2)
    g.arc(b[0], b[1], r2, ang - Math.PI / 2, ang + Math.PI / 2)
    g.closePath()
  })
}
const line = (g: G, pts: V[], w: number, color: string) => {
  g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke()
}

// Where a foot is during one step: on the ground moving back, then swinging forward
function foot(phase: number): V {
  const p = ((phase % 1) + 1) % 1
  if (p < STANCE) return [STRIDE / 2 - STRIDE * (p / STANCE), 0]
  const u = (p - STANCE) / (1 - STANCE)
  return [-STRIDE / 2 + STRIDE * smooth(u), -Math.sin(Math.PI * u) * 10]
}

function person(g: G, p: Pose, layer: 'back' | 'body' | 'front') {
  const { look, walk, hug, bow } = p
  const woman = look.g === 'f'
  const breathe = Math.sin(p.t * 2.2) * 0.5 * (1 - walk)
  const bob = walk * (Math.cos(p.phase * Math.PI * 4) * -1.4 - 3.6) // knees bend a little when walking
  const hip: V = [-bow * 3, GROUND - 66 - bob]
  const lean = 1.5 + walk * 3 + hug * 7 + bow * 9
  const sh: V = [hip[0] + lean, hip[1] - 41 + bow * 4 + breathe]
  g.save(); g.translate(p.x, 0); g.scale(p.dir, 1)

  const leg = (offset: number, far: boolean) => {
    const [fx, fy] = foot(p.phase + offset)
    const target: V = [hip[0] * (1 - walk) + (fx * walk) + (far ? -3 : 3) * (1 - walk), GROUND - 4 + fy * walk]
    const [knee, end] = joint(hip, target, THIGH, SHIN, -1)
    const cloth = far ? shade(look.pants, -0.28) : look.pants
    bone(g, hip, knee, 7.2, 5, cloth)
    bone(g, knee, end, 5, 3.4, cloth)
    const toe = fy < -1 ? 0.35 : 0
    g.save(); g.translate(end[0], end[1]); g.rotate(toe * walk)
    path(g, woman ? '#6b3f34' : '#14151a', () => { g.moveTo(-4, -2); g.quadraticCurveTo(3, -4, 10, 0); g.quadraticCurveTo(13, 4, 9, 5); g.lineTo(-4, 5); g.closePath() })
    g.restore()
  }
  const arm = (offset: number, front: boolean) => {
    const s: V = [sh[0] + (front ? 1 : -2), sh[1] + 6]
    const swing = Math.sin((p.phase + offset) * Math.PI * 2) * walk
    let hand: V = [s[0] + swing * 15 + 2, s[1] + 41 - Math.abs(swing) * 5]
    if (front && p.wave) hand = mix(hand, [s[0] + 28, s[1] + 8 + Math.sin(p.t * 7) * 2.5], p.wave)
    // palms together in front of the chest
    hand = mix(hand, [sh[0] + 16, sh[1] + 13], bow)
    // arms around the other person
    hand = mix(hand, [s[0] + 39, s[1] + (front ? 17 : 4)], hug)
    const [elbow, end] = joint(s, hand, UPPER, FORE, 1)
    const cloth = front ? look.top : shade(look.top, -0.25)
    bone(g, s, elbow, 5.6, 4.2, cloth)
    bone(g, elbow, end, 4.2, 3, look.suit ? cloth : woman ? cloth : look.skin)
    if (look.suit) bone(g, mix(elbow, end, 0.82), mix(elbow, end, 0.92), 3.2, 3.2, '#f4f6fb')
    const a = Math.atan2(end[1] - elbow[1], end[0] - elbow[0])
    if (bow > 0.6) oval(g, end[0] + 1, end[1] - 3, 2.6, 5.6, look.skin, 0.25)
    else oval(g, end[0] + Math.cos(a) * 3, end[1] + Math.sin(a) * 3, 4.6, 3.1, look.skin, a)
  }

  if (layer === 'back') { leg(0.5, true); arm(0, false) }
  if (layer === 'front') arm(0.5, true)
  if (layer === 'body') {
    leg(0, false)
    const cloth = g.createLinearGradient(sh[0] - 14, 0, sh[0] + 16, 0)
    cloth.addColorStop(0, shade(look.top, -0.2)); cloth.addColorStop(0.55, look.top); cloth.addColorStop(1, shade(look.top, 0.12))
    const hem = woman ? hip[1] + 27 : look.suit ? hip[1] + 9 : look.head === 'cap' ? hip[1] + 26 : hip[1] + 6
    const flare = woman ? 6 : 1
    path(g, cloth, () => {
      g.moveTo(hip[0] - 9 - flare + swingHem(p), hem)
      g.quadraticCurveTo(hip[0] - 7, hip[1] - 14, sh[0] - 10, sh[1] + 5)
      g.quadraticCurveTo(sh[0] - 6, sh[1] - 4, sh[0] + 2, sh[1] - 4)
      g.quadraticCurveTo(sh[0] + 11, sh[1] - 1, sh[0] + (woman ? 12 : 11), sh[1] + 16)
      g.quadraticCurveTo(hip[0] + 7, hip[1] - 12, hip[0] + 9 + flare + swingHem(p), hem)
      g.closePath()
    })
    if (look.suit) {
      path(g, '#f7f8fc', () => { g.moveTo(sh[0] + 3, sh[1] - 3); g.lineTo(sh[0] + 10, sh[1] + 3); g.lineTo(sh[0] + 6, sh[1] + 22); g.closePath() })
      path(g, '#aab3c6', () => { g.moveTo(sh[0] + 6, sh[1]); g.lineTo(sh[0] + 9, sh[1] + 2); g.lineTo(sh[0] + 8, sh[1] + 17); g.lineTo(sh[0] + 6, sh[1] + 21); g.closePath() })
      line(g, [[sh[0] + 2, sh[1] - 3], [sh[0] + 6, sh[1] + 23], [hip[0] + 7, hem]], 1, shade(look.top, 0.25))
      oval(g, hip[0] + 7, hip[1] - 6, 1.3, 1.3, shade(look.top, 0.4))
    }
    // head
    const hx = sh[0] + 3 + p.shake * 2.6 + bow * 3 + hug * 2
    const hy = sh[1] - 17 + bow * 6 + Math.abs(p.nod) * 3
    const turn = p.shake * 2.2
    const cloth2 = look.orna ?? look.top
    if (look.head === 'hijab') path(g, cloth2, () => {
      g.moveTo(hx + 3, hy - 15); g.bezierCurveTo(hx - 19, hy - 17, hx - 13, hy + 5, sh[0] - 11, sh[1] + 15)
      g.quadraticCurveTo(sh[0] + 2, sh[1] + 20, sh[0] + 9, sh[1] + 6); g.quadraticCurveTo(hx + 14, hy + 4, hx + 3, hy - 15)
    })
    if (look.head === 'long') path(g, look.hair, () => {
      g.moveTo(hx, hy - 13); g.bezierCurveTo(hx - 17, hy - 12, hx - 9, hy + 12, hx - 15 - swingHem(p), hy + 29)
      g.quadraticCurveTo(hx - 6, hy + 32, hx - 2, hy + 24); g.lineTo(hx + 2, hy)
    })
    if (look.head === 'bun') oval(g, hx - 11, hy + 3, 7, 7, look.hair)
    bone(g, [sh[0] + 2, sh[1] - 1], [hx - 0.5, hy + 6], 4.4, 4, shade(look.skin, -0.1))
    const skin = g.createRadialGradient(hx + 4, hy - 3, 2, hx, hy, 15)
    skin.addColorStop(0, shade(look.skin, 0.14)); skin.addColorStop(1, shade(look.skin, -0.08))
    // side of the face: forehead, nose, lips, chin and jaw
    path(g, skin, () => {
      g.moveTo(hx - 9, hy - 2); g.bezierCurveTo(hx - 10, hy - 15, hx + 9, hy - 15, hx + 9 + turn, hy - 4)
      g.lineTo(hx + 12.5 + turn, hy + 2); g.quadraticCurveTo(hx + 13 + turn, hy + 4, hx + 9.5 + turn, hy + 4.2)
      g.quadraticCurveTo(hx + 10.5 + turn, hy + 9, hx + 7, hy + 11.5); g.quadraticCurveTo(hx + 1, hy + 13, hx - 4, hy + 7)
      g.quadraticCurveTo(hx - 9, hy + 4, hx - 9, hy - 2)
    })
    oval(g, hx - 3.6, hy + 0.5, 2.1, 3.1, shade(look.skin, -0.18))
    const closed = hug > 0.7 || bow > 0.75 || (p.t + p.x * 0.013) % 3.4 < 0.13
    const ex = hx + 5 + turn
    if (closed) line(g, [[ex - 1.8, hy - 2], [ex, hy - 1], [ex + 1.8, hy - 2]], 1, '#2a1a14')
    else { oval(g, ex, hy - 2, 1.9, 1.4, '#fff'); oval(g, ex + 0.6, hy - 2, 1, 1.15, '#2a1a14') }
    line(g, [[ex - 2.6, hy - 5], [ex + 0.5, hy - 6], [ex + 2.6, hy - 5.2]], woman ? 0.9 : 1.5, look.hair)
    const open = p.talk ? Math.abs(Math.sin(p.t * 13)) * 1.8 : 0
    if (open > 0.4) oval(g, hx + 7.5 + turn, hy + 7.4, 2, open, '#6d2f2a')
    else line(g, [[hx + 5.5 + turn, hy + 7], [hx + 8 + turn, hy + 7.8], [hx + 10 + turn, hy + 6.8]], woman ? 1.5 : 1, woman ? '#b0505a' : '#8a4a40')
    if (woman) oval(g, hx + 3, hy + 3.5, 2.4, 1.5, 'rgba(225,110,110,.28)')
    if (look.beard) {
      line(g, [[hx + 5 + turn, hy + 5.8], [hx + 10.5 + turn, hy + 5.6]], 1.6, look.hair)
      path(g, look.suit ? 'rgba(22,16,14,.7)' : look.hair, () => {
        g.moveTo(hx - 3, hy + 6); g.quadraticCurveTo(hx + 2, hy + 15, hx + 9, hy + 10)
        g.quadraticCurveTo(hx + 6, hy + 10, hx + 3, hy + 9); g.quadraticCurveTo(hx, hy + 8, hx - 3, hy + 6)
      })
    }
    if (look.head === 'hijab') line(g, [[hx + 6, hy - 11], [hx - 4, hy - 10], [hx - 6, hy + 2], [hx - 1, hy + 12]], 4.2, cloth2)
    else path(g, look.hair, () => {
      g.moveTo(hx - 9.5, hy + (woman ? 6 : 1)); g.bezierCurveTo(hx - 14, hy - 12, hx - 4, hy - 18.5, hx + 5, hy - 15)
      g.bezierCurveTo(hx + 11, hy - 14, hx + 12, hy - 9, hx + 10, hy - 6)
      g.quadraticCurveTo(hx + 4, hy - 10, hx - 1, hy - 7); g.quadraticCurveTo(hx - 5, hy - 5, hx - 6, hy + 1)
    })
    if (look.head === 'cap') path(g, '#f6f7fa', () => { g.ellipse(hx - 1, hy - 10, 10.5, 7, -0.12, Math.PI, Math.PI * 2) })
    // scarf across the chest
    if (woman && look.head !== 'hijab') line(g, [[sh[0] - 6, sh[1] + 2], [sh[0] + 9, sh[1] + 19], [sh[0] + 1, sh[1] - 1]], 3.6, cloth2)
  }
  g.restore()
}
const swingHem = (p: Pose) => Math.sin(p.phase * Math.PI * 4) * 1.6 * p.walk

function bubble(g: G, x: number, text: string, mine: boolean, k: number) {
  g.save(); g.font = '600 12.5px Inter, "Noto Sans Bengali", sans-serif'
  const lines = ['']
  for (const word of text.split(' ')) {
    const next = (lines[lines.length - 1] + ' ' + word).trim()
    if (g.measureText(next).width > 150 && lines[lines.length - 1]) lines.push(word)
    else lines[lines.length - 1] = next
  }
  const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 24, h = lines.length * 17 + 12
  const left = Math.max(6, Math.min(W - w - 6, x - w / 2)), bottom = 80
  g.translate(x, bottom); g.scale(k, k); g.translate(-x, -bottom)
  g.shadowColor = 'rgba(30,50,110,.22)'; g.shadowBlur = 9; g.shadowOffsetY = 3
  path(g, mine ? '#2f6bdc' : '#ffffff', () => g.roundRect(left, bottom - h, w, h, mine ? [14, 14, 14, 3] : [14, 14, 3, 14]))
  g.shadowColor = 'transparent'
  g.fillStyle = mine ? '#fff' : '#17264a'; g.textAlign = 'center'; g.textBaseline = 'middle'
  lines.forEach((l, i) => g.fillText(l, left + w / 2, bottom - h + 14.5 + i * 17))
  g.restore()
}

const mod = (v: number, m: number) => ((v % m) + m) % m
function street(g: G, far: number, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, GROUND)
  sky.addColorStop(0, '#dce9ff'); sky.addColorStop(0.65, '#f4f7ff'); sky.addColorStop(1, '#fdf3ea')
  g.fillStyle = sky; g.fillRect(0, 0, W, GROUND)
  oval(g, 306, 38, 15, 15, '#ffd9a0')
  for (let i = 0; i < 3; i++) {
    const x = mod(i * 150 + 60 - t * 3 - far * 0.04, 460) - 50, y = 26 + i * 17
    for (const [dx, dy, r] of [[0, 0, 9], [11, -5, 11], [23, 0, 8]]) oval(g, x + dx, y + dy, r, r * 0.7, 'rgba(255,255,255,.85)')
  }
  for (let i = 0; i < 8; i++) { // buildings
    const x = mod(i * 72 - far * 0.22, 576) - 90, h = 78 + ((i * 43) % 60), top = GROUND - 26 - h
    g.fillStyle = ['#c4d4f4', '#cddcf6', '#bccdf0'][i % 3]; g.fillRect(x, top, 54, h + 26)
    for (let yy = top + 9; yy < GROUND - 42; yy += 15) for (let xx = x + 8; xx < x + 46; xx += 14) {
      g.fillStyle = (xx - x + yy - top + i * 7) % 5 < 2 ? '#fdf0c8' : '#eaf1ff'; g.fillRect(xx, yy, 7, 8)
    }
  }
  for (let i = 0; i < 4; i++) { // trees and lamp posts
    const x = mod(i * 134 - far * 0.55, 536) - 80
    bone(g, [x, GROUND - 8], [x, GROUND - 48], 3.5, 2.2, '#8a6a52')
    for (const [dx, dy, r] of [[0, -62, 17], [-12, -52, 12], [12, -53, 13]]) oval(g, x + dx, GROUND + dy, r, r, '#8fc3a4')
    oval(g, x - 4, GROUND - 66, 10, 9, '#a6d3b6')
    line(g, [[x + 66, GROUND - 6], [x + 66, GROUND - 92], [x + 76, GROUND - 92]], 2.2, '#8793b3')
    oval(g, x + 77, GROUND - 90, 4, 3, '#ffe2a6')
  }
  const road = g.createLinearGradient(0, GROUND - 12, 0, H)
  road.addColorStop(0, '#e6e9f2'); road.addColorStop(1, '#c9d0e2')
  g.fillStyle = road; g.fillRect(0, GROUND - 8, W, H - GROUND + 8)
  for (let x = -mod(far, 40); x < W + 20; x += 40) line(g, [[x + 8, GROUND - 8], [x - 8, H]], 1, '#bcc4da')
  line(g, [[0, GROUND - 8], [W, GROUND - 8]], 1.5, '#aab4cf')
}

export default function WalkScene(props: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef(props)
  live.current = props

  useEffect(() => {
    const c = ref.current!
    const g = c.getContext('2d')!
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    c.width = W * dpr; c.height = H * dpr
    g.setTransform(dpr, 0, 0, dpr, 0, 0)

    type Step = 'idle' | 'walk' | 'ask' | 'no' | 'bye' | 'yes' | 'meet'
    let step: Step = 'idle', t = 0, clock = 0, far = 0, phase = 0, walk = 0, n = 0, told = false
    let npcX = W + 40, oldX = -200
    let npc = WOMEN[0], old = MEN[0]
    const to = (s: Step) => { step = s; t = 0 }
    const pick = (): Look => {
      const L = live.current
      const g2: G2 = L.found && L.peer ? L.peer : L.want !== 'any' ? L.want : n % 2 ? 'm' : 'f'
      const list = g2 === 'm' ? MEN : WOMEN
      return list[(Math.floor(n / (L.want === 'any' ? 2 : 1))) % list.length]
    }
    const draw = (people: Pose[]) => {
      for (const layer of ['back', 'body', 'front'] as const) people.forEach((p) => person(g, p, layer))
    }
    const still = (x: number, dir: 1 | -1, look: Look): Pose =>
      ({ x, dir, look, t: clock, phase: 0, walk: 0, hug: 0, bow: 0, shake: 0, nod: 0, wave: 0, talk: false })

    let raf = 0, last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt; clock += dt
      const L = live.current
      if (!L.searching && !L.found) { if (step !== 'idle') { to('idle'); oldX = -200 } }
      else if (step === 'idle') { npc = pick(); npcX = W + 30; told = false; to('walk') }

      walk += ((step === 'walk' ? 1 : 0) - walk) * Math.min(1, dt * 7)
      // the ground moves exactly as fast as the foot that stands on it, so feet do not slide
      const cycle = L.found ? 0.8 : 1.05
      if (walk > 0.02) {
        phase += dt / cycle
        const d = dt * (STRIDE / (STANCE * cycle)) * walk
        far += d; oldX -= d
        if (step === 'walk') {
          npcX -= d
          if (npcX <= HERO_X + MEET) { npcX = HERO_X + MEET; to('ask') }
        }
      }
      if (step === 'ask' && t > 1.7) to(L.found && (!L.peer || npc.g === L.peer) ? 'yes' : 'no')
      if (step === 'no' && t > 1.5) to('bye')
      if (step === 'bye' && t > 1) { old = npc; oldX = npcX; n++; npc = pick(); npcX = W + 40; to('walk') }
      if (step === 'yes' && t > 1.3) to('meet')
      if (step === 'meet' && t > 2.8 && !told) { told = true; L.onMet() }

      const same = npc.g === L.me
      const k = step === 'meet' ? smooth(t / 0.9) : 0
      const hug = same ? k : 0, bow = same ? 0 : k
      const me: Pose = {
        ...still(HERO_X + hug * 19 - bow * 9, 1, HERO[L.me]), phase, walk, hug, bow,
        wave: step === 'ask' ? smooth(t * 3) * (1 - smooth((t - 1.3) * 3)) : step === 'idle' ? 0.6 : 0,
        nod: step === 'bye' ? Math.sin(t * 6) : 0,
        talk: (step === 'ask' && t < 1.2) || step === 'bye' || (step === 'meet' && t > 1),
      }
      const them: Pose = {
        ...still(npcX - hug * 19 + bow * 9, -1, npc), hug, bow,
        shake: step === 'no' ? Math.sin(t * 9) * (1 - smooth(t - 0.6)) : 0,
        nod: step === 'yes' ? Math.sin(t * 8) : 0,
        talk: (step === 'no' || step === 'yes') && t < 1,
      }
      if (step === 'idle') me.x = W / 2

      street(g, far, clock)
      // passers-by behind
      g.save(); g.globalAlpha = 0.42
      for (let i = 0; i < 4; i++) {
        const dir = i % 2 ? 1 : -1
        const x = mod(i * 118 + dir * clock * 17 - far * 0.7, 470) - 55
        g.save(); g.translate(x, GROUND - 14); g.scale(0.56, 0.56); g.translate(-x, -GROUND)
        const look = (i % 2 ? MEN : WOMEN)[(i + 1) % 4]
        draw([{ ...still(x, dir as 1 | -1, look), phase: clock / 1.1 + i * 0.3, walk: 1 }])
        g.restore()
      }
      g.restore()
      const near = step === 'idle' ? [me] : [them, me]
      for (const p of near) oval(g, p.x, GROUND + 2, 23, 4.5, 'rgba(30,45,90,.16)')
      // the one who said no stays behind while our walker goes on
      if (oldX > -60 && step !== 'idle') draw([still(oldX, -1, old)])
      draw(near)

      const pop = smooth(t * 5)
      if (step === 'ask') bubble(g, HERO_X, ASK[n % ASK.length], true, pop)
      if (step === 'no') bubble(g, npcX, NO[n % NO.length], false, pop)
      if (step === 'bye') bubble(g, HERO_X, BYE[n % BYE.length], true, pop)
      if (step === 'yes') bubble(g, npcX, YES[n % YES.length], false, pop)
      if (step === 'meet' && t > 0.9) {
        bubble(g, (me.x + them.x) / 2, GLAD[n % GLAD.length], true, smooth((t - 0.9) * 5))
        for (let i = 0; i < 7; i++) {
          const f = (t * 0.5 + i / 7) % 1
          g.globalAlpha = 1 - f; g.fillStyle = i % 2 ? '#3f7be0' : '#ef5b7b'
          g.font = `${11 + (i % 3) * 4}px sans-serif`; g.textAlign = 'center'
          g.fillText(same ? '\u2665' : '\u2726', (me.x + them.x) / 2 + Math.sin(i * 2.4 + f * 4) * 52, 190 - f * 100)
        }
        g.globalAlpha = 1
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  // People who turned motion off should not wait for the walking to finish
  useEffect(() => {
    if (!props.found || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setTimeout(() => live.current.onMet(), 600)
    return () => window.clearTimeout(t)
  }, [props.found])

  return <canvas ref={ref} role="img" aria-label="A person walking down a street, asking people to talk" className="mx-auto block w-full max-w-sm overflow-hidden rounded-3xl shadow-soft" />
}
