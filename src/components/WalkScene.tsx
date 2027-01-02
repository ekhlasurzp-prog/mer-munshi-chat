import { useEffect, useRef } from 'react'

// Random chat: a man or woman (the same as the user) walks down a street and asks people to talk.
// People say no until the server finds a partner. Then the next one says yes:
// man with woman exchange salam from a distance (no touching, eyes lowered, right hand on the chest),
// two of the same kind shake hands and embrace.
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

const W = 360, H = 292, GROUND = 258, HERO_X = 122, MEET = 66
const THIGH = 34.2, SHIN = 33.8, UPPER = 24, FORE = 23, STRIDE = 36, STANCE = 0.6

type G = CanvasRenderingContext2D
type V = [number, number]
type Pose = {
  x: number; dir: 1 | -1; look: Look; t: number; phase: number; walk: number
  hug: number; bow: number; shake: number; nod: number; wave: number; talk: boolean; act?: Act; busy?: number; sit?: number
}
// What a person is busy with. "busy" goes from 1 to 0 when they look up to answer.
type Act = 'stroll' | 'phone' | 'paper' | 'tea' | 'bag' | 'sit'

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
let flat = false // true while drawing the small people far behind
// A rounded, tapering piece of an arm or leg
function bone(g: G, a: V, b: V, r1: number, r2: number, color: string) {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0])
  path(g, color, () => {
    g.arc(a[0], a[1], r1, ang + Math.PI / 2, ang - Math.PI / 2)
    g.arc(b[0], b[1], r2, ang - Math.PI / 2, ang + Math.PI / 2)
    g.closePath()
  })
  if (flat) return
  // round the limb: shade on one side, sunlight on the other
  const nx = -Math.sin(ang), ny = Math.cos(ang), r = Math.max(r1, r2), side = nx >= 0 ? 1 : -1
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2
  const round = g.createLinearGradient(mx - nx * r * side, my - ny * r * side, mx + nx * r * side, my + ny * r * side)
  round.addColorStop(0, 'rgba(8,8,20,.34)'); round.addColorStop(0.55, 'rgba(8,8,20,0)'); round.addColorStop(1, 'rgba(255,226,180,.2)')
  g.fillStyle = round; g.fill()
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
  // legs stay almost straight, so the body is carried tall
  const height = 67.6 * (1 - walk) + walk * (66.3 - Math.cos(p.phase * Math.PI * 4) * 0.9)
  const sit = p.sit ?? 0, busy = p.busy ?? 0
  const reading = (p.act === 'phone' || p.act === 'paper' || p.act === 'sit') ? busy : 0
  const hip: V = [-sit * 4, GROUND - 4 - (height * (1 - sit) + 33 * sit)]
  const lean = walk * 0.8 + hug * 5 // back straight, chest out
  const sh: V = [hip[0] + lean, hip[1] - 43 + breathe]
  g.save(); g.translate(p.x, 0); g.scale(p.dir, 1)

  const leg = (offset: number, far: boolean) => {
    const [fx, fy] = foot(p.phase + offset)
    const target: V = [(hip[0] * (1 - walk) + (fx * walk) + (far ? -3 : 3) * (1 - walk)) * (1 - sit) + (far ? 20 : 27) * sit, GROUND - 4 + fy * walk]
    const [knee, end] = joint(hip, target, THIGH, SHIN, -1)
    const cloth = far ? shade(look.pants, -0.28) : look.pants
    bone(g, hip, knee, 7, 4.9, cloth)
    bone(g, knee, end, 4.9, 3.5, cloth)
    if (!far) line(g, [[hip[0] + 3, hip[1] + 6], [knee[0] + 2.5, knee[1]], [end[0] + 1.6, end[1] - 3]], 0.8, 'rgba(255,255,255,.2)') // pressed crease catching the sun
    const touch = 1 + (fy * walk) / 10 // 1 on the ground, 0 at the top of the swing
    softSpot(g, end[0] + 2, GROUND + 1.5, 10 + (1 - touch) * 4, 2.2, 0.12 + 0.5 * touch * (1 - sit))
    const roll = fy < -1 ? 0.3 : fx > STRIDE * 0.38 ? -0.22 : 0 // toe off, heel strike
    g.save(); g.translate(end[0], end[1]); g.rotate(roll * walk)
    path(g, woman ? '#6b3f34' : '#14151a', () => { g.moveTo(-4, -2); g.quadraticCurveTo(3, -4, 10, 0); g.quadraticCurveTo(13, 4, 9, 5); g.lineTo(-4, 5); g.closePath() })
    line(g, [[1, -1.4], [7, 0.4]], 1, 'rgba(255,255,255,.55)') // polish
    line(g, [[-4, 5], [9.5, 5]], 1.2, '#050506')
    g.restore()
  }
  const arm = (offset: number, front: boolean) => {
    const s: V = [sh[0] + (front ? 1 : -2), sh[1] + 6]
    const swing = Math.sin((p.phase + offset) * Math.PI * 2) * walk
    const late = Math.sin((p.phase + offset - 0.07) * Math.PI * 2) * walk // the forearm trails the upper arm
    let hand: V = [s[0] + late * 15 + 2, s[1] + 45.8 - Math.max(0, late) * 10 - Math.abs(swing) * 2.5]
    if (front && p.act === 'bag') hand = [s[0] + 5 + swing * 4, s[1] + 40]
    if (front && (p.act === 'phone' || p.act === 'sit')) hand = mix(hand, [sh[0] + 17, sh[1] + 17], busy)
    if (p.act === 'paper') hand = mix(hand, [sh[0] + (front ? 20 : 16), sh[1] + (front ? 18 : 12)], busy)
    if (front && p.act === 'tea') { // sips now and then
      const sip = Math.pow(Math.max(0, Math.sin(p.t * 1.5)), 3)
      hand = mix(hand, mix([sh[0] + 17, sh[1] + 22], [sh[0] + 13, sh[1] - 8], sip), busy)
    }
    if (front && p.wave) hand = mix(hand, [s[0] + 28, s[1] + 8 + Math.sin(p.t * 7) * 2.5], p.wave)
    // a little hand movement while speaking
    if (front && p.talk && !walk) hand = mix(hand, [s[0] + 17, s[1] + 24 + Math.sin(p.t * 5) * 3], 0.7 * (1 - Math.max(bow, hug)))
    // salam: the right hand rests on the chest
    if (front) hand = mix(hand, [sh[0] + 7, sh[1] + 18], bow)
    // arms around the other person
    hand = mix(hand, [s[0] + 39, s[1] + (front ? 17 : 4)], hug)
    const [elbow, end] = joint(s, hand, UPPER, FORE, 1)
    const cloth = front ? look.top : shade(look.top, -0.25)
    bone(g, s, elbow, 5.6, 4.2, cloth)
    if (front) line(g, [[s[0] + 2, s[1]], [elbow[0] + 2, elbow[1] - 2]], 1, 'rgba(255,255,255,.2)')
    bone(g, elbow, end, 4.2, 3, look.suit ? cloth : woman ? cloth : look.skin)
    if (look.suit) bone(g, mix(elbow, end, 0.82), mix(elbow, end, 0.92), 3.2, 3.2, '#f4f6fb')
    const a = Math.atan2(end[1] - elbow[1], end[0] - elbow[0])
    const palm: V = [end[0] + Math.cos(a) * 3, end[1] + Math.sin(a) * 3]
    if (front && (p.act === 'phone' || p.act === 'sit') && busy > 0.3) {
      g.save(); g.translate(palm[0] + 2, palm[1] - 4); g.rotate(0.35); g.fillStyle = '#15171d'; g.fillRect(-2.2, -6, 4.4, 10); g.fillStyle = '#9fd0ff'; g.fillRect(-2.2, -5, 1.2, 8); g.restore()
    }
    if (front && p.act === 'paper' && busy > 0.3) { // the newspaper is held by both hands
      path(g, '#eee9dc', () => { g.moveTo(palm[0] - 2, palm[1] - 19); g.lineTo(palm[0] + 9, palm[1] - 22); g.lineTo(palm[0] + 10, palm[1] + 3); g.lineTo(palm[0] - 1, palm[1] + 6); g.closePath() })
      for (let i = 0; i < 6; i++) line(g, [[palm[0] + 0.5, palm[1] - 15 + i * 3.4], [palm[0] + 8, palm[1] - 17 + i * 3.4]], i ? 0.6 : 1.8, '#6b6860')
      oval(g, palm[0], palm[1], 3, 2.4, look.skin)
    }
    if (front && p.act === 'tea') {
      path(g, '#f7f3ea', () => { g.moveTo(palm[0] - 1, palm[1] - 7); g.lineTo(palm[0] + 6, palm[1] - 7); g.lineTo(palm[0] + 5, palm[1] + 1); g.lineTo(palm[0], palm[1] + 1); g.closePath() })
      g.fillStyle = '#b4532f'; g.fillRect(palm[0] - 0.4, palm[1] - 4.5, 5.8, 2.6)
      for (let i = 0; i < 2; i++) { const f = (p.t * 0.6 + i * 0.5) % 1; oval(g, palm[0] + 2.5 + Math.sin(f * 7) * 2, palm[1] - 9 - f * 13, 1.4 + f * 2, 1.4 + f * 2, `rgba(255,255,255,${0.45 * (1 - f)})`) }
    }
    if (front && p.act === 'bag') {
      line(g, [[end[0] - 4, end[1] + 11], [end[0], end[1] + 3], [end[0] + 5, end[1] + 11]], 1.2, '#3b2b20')
      path(g, '#b78a55', () => g.roundRect(end[0] - 8, end[1] + 10, 17, 17, 2))
      g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(end[0] - 8, end[1] + 10, 5, 17)
      oval(g, end[0] - 1, end[1] + 10, 3.4, 2.6, '#4f8a3c'); oval(g, end[0] + 4, end[1] + 10, 2.6, 2.4, '#c7432f')
    }
    g.save(); g.translate(end[0], end[1]); g.rotate(a)
    path(g, look.skin, () => { g.moveTo(-0.5, -2.2); g.quadraticCurveTo(4, -3.2, 6.5, -1.6); g.quadraticCurveTo(9, 0.4, 7, 2); g.quadraticCurveTo(3, 3, -0.5, 2.1); g.closePath() })
    g.restore()
    line(g, [palm, [palm[0] + Math.cos(a - 0.8) * 3.6, palm[1] + Math.sin(a - 0.8) * 3.6]], 1.7, look.skin) // thumb
    line(g, [[palm[0] + Math.cos(a) * 1, palm[1] + Math.sin(a) * 1], [palm[0] + Math.cos(a) * 4, palm[1] + Math.sin(a) * 4]], 0.6, shade(look.skin, -0.3))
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
    const flutter = Math.sin(p.t * 3.1 + p.x * 0.05) * 0.8
    g.strokeStyle = 'rgba(10,10,25,.2)'; g.lineWidth = 0.9; g.beginPath()
    g.moveTo(sh[0] - 3, sh[1] + 13); g.quadraticCurveTo(sh[0] + 1, sh[1] + 27, hip[0] - 3 + flutter, hem - 5)
    g.moveTo(sh[0] + 6, sh[1] + 24); g.quadraticCurveTo(hip[0] + 5, hip[1] - 8, hip[0] + 2 + flutter, hem - 2)
    g.stroke()
    if (look.suit) {
      path(g, '#f7f8fc', () => { g.moveTo(sh[0] + 3, sh[1] - 3); g.lineTo(sh[0] + 10, sh[1] + 3); g.lineTo(sh[0] + 6, sh[1] + 22); g.closePath() })
      path(g, '#aab3c6', () => { g.moveTo(sh[0] + 6, sh[1]); g.lineTo(sh[0] + 9, sh[1] + 2); g.lineTo(sh[0] + 8, sh[1] + 17); g.lineTo(sh[0] + 6, sh[1] + 21); g.closePath() })
      line(g, [[sh[0] + 2, sh[1] - 3], [sh[0] + 6, sh[1] + 23], [hip[0] + 7, hem]], 1, shade(look.top, 0.25))
      oval(g, hip[0] + 7, hip[1] - 6, 1.3, 1.3, shade(look.top, 0.4))
    }
    // head
    const hx = sh[0] + 1 + p.shake * 2.6 + bow * 1 + hug * 2 + reading * 2
    const hy = sh[1] - 18 + reading * 3 + bow * 2.5 + Math.abs(p.nod) * 2.5 + Math.sin(p.phase * Math.PI * 4 - 1) * 0.6 * walk // chin up; lowered only a little for salam
    const turn = p.shake * 2.2
    const cloth2 = look.orna ?? look.top
    g.save(); g.translate(hx, hy + 8); g.scale(0.9, 0.9); g.translate(-hx, -hy - 8) // adult proportions
    if (look.head === 'hijab') path(g, cloth2, () => {
      g.moveTo(hx + 3, hy - 15); g.bezierCurveTo(hx - 19, hy - 17, hx - 13, hy + 5, sh[0] - 11, sh[1] + 15)
      g.quadraticCurveTo(sh[0] + 2, sh[1] + 20, sh[0] + 9, sh[1] + 6); g.quadraticCurveTo(hx + 14, hy + 4, hx + 3, hy - 15)
    })
    const drift = swingHem({ ...p, phase: p.phase - 0.09 }) + walk * 1.2 + Math.sin(p.t * 1.7 + p.x * 0.03) * 0.8
    if (look.head === 'long') path(g, look.hair, () => {
      g.moveTo(hx, hy - 13); g.bezierCurveTo(hx - 17, hy - 12, hx - 9, hy + 12, hx - 15 - drift, hy + 29)
      g.quadraticCurveTo(hx - 6 - drift * 0.4, hy + 32, hx - 2, hy + 24); g.lineTo(hx + 2, hy)
    })
    if (look.head === 'bun') oval(g, hx - 11, hy + 3, 7, 7, look.hair)
    bone(g, [sh[0] + 1, sh[1] - 2], [hx - 0.5, hy + 6], 4.4, 3.9, shade(look.skin, -0.1))
    const skin = g.createRadialGradient(hx + 4, hy - 3, 2, hx, hy, 15)
    skin.addColorStop(0, shade(look.skin, 0.14)); skin.addColorStop(1, shade(look.skin, -0.08))
    // side of the face: forehead, nose, lips, chin and jaw
    path(g, skin, () => {
      g.moveTo(hx - 9, hy - 2); g.bezierCurveTo(hx - 10, hy - 15, hx + 8.5, hy - 15, hx + 8.8 + turn, hy - 4)
      g.quadraticCurveTo(hx + 8.4 + turn, hy - 2, hx + 9 + turn, hy - 1) // bridge of the nose
      g.quadraticCurveTo(hx + 11.4 + turn, hy + 2.4, hx + 10.8 + turn, hy + 3.2); g.quadraticCurveTo(hx + 10.4 + turn, hy + 4.2, hx + 9 + turn, hy + 4.4)
      g.quadraticCurveTo(hx + 10.2 + turn, hy + 7, hx + 9 + turn, hy + 8.4); g.quadraticCurveTo(hx + 9.6, hy + 11.4, hx + 6, hy + 12)
      g.quadraticCurveTo(hx, hy + 12.5, hx - 4, hy + 7); g.quadraticCurveTo(hx - 9, hy + 4, hx - 9, hy - 2)
    })
    oval(g, hx - 3.6, hy + 0.5, 2.1, 3.1, shade(look.skin, -0.18))
    const closed = hug > 0.7 || bow > 0.5 || (p.t + p.x * 0.013) % 3.4 < 0.13 // lowered gaze during salam
    const ex = hx + 5 + turn
    if (closed) line(g, [[ex - 1.8, hy - 2], [ex, hy - 1], [ex + 1.8, hy - 2]], 1, '#2a1a14')
    else {
      oval(g, ex, hy - 2, 1.55, 0.85, '#e6d8cf'); oval(g, ex + 0.45, hy - 2, 0.75, 0.85, '#24140e')
      line(g, [[ex - 1.7, hy - 2.5], [ex, hy - 3.1], [ex + 1.7, hy - 2.4]], 0.7, '#2a1a14')
    }
    // shading of nose, cheek and jaw
    line(g, [[hx + 9.6 + turn, hy + 3.3], [hx + 8.4 + turn, hy + 3.9]], 0.6, shade(look.skin, -0.3)) // nostril only
    oval(g, hx - 1, hy + 5, 4.4, 3, 'rgba(70,30,15,.12)', 0.5)
    line(g, [[ex - 2.6, hy - 5], [ex + 0.5, hy - 6], [ex + 2.6, hy - 5.2]], woman ? 0.9 : 1.5, look.hair)
    const open = p.talk ? Math.abs(Math.sin(p.t * 13)) * 1.8 : 0
    if (open > 0.4) oval(g, hx + 7.5 + turn, hy + 7.4, 2, open, '#6d2f2a')
    else line(g, [[hx + 5.5 + turn, hy + 7], [hx + 7.6 + turn, hy + 7.5], [hx + 9.4 + turn, hy + 6.8]], woman ? 1.2 : 1, woman ? '#9c4a50' : '#8a4a40')
    if (woman) oval(g, hx + 3, hy + 3.5, 2.4, 1.5, 'rgba(225,110,110,.18)')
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
    if (look.head !== 'hijab') for (let i = 0; i < 4; i++) // strands of hair catching light
      line(g, [[hx - 10 + i * 2, hy - 3 - i * 2.4], [hx - 5 + i * 3, hy - 11 - i * 1.3], [hx + 2 + i * 2.4, hy - 14 + i * 0.8]], 0.35, 'rgba(255,226,190,.15)')
    if (look.head === 'cap') path(g, '#f6f7fa', () => { g.ellipse(hx - 1, hy - 10, 10.5, 7, -0.12, Math.PI, Math.PI * 2) })
    g.restore()
    // sunlight along the side that faces the sun
    const lit = p.dir === 1 ? 'rgba(255,214,140,.6)' : 'rgba(255,240,205,.3)'
    line(g, [[sh[0] + 9, sh[1] + 4], [sh[0] + (woman ? 11 : 10), sh[1] + 17], [hip[0] + 8, hip[1] - 6]], 1.4, lit)
    if (look.head !== 'hijab') line(g, [[hx + 3, hy - 14.5], [hx + 9, hy - 11.5]], 1.3, lit)
    // scarf across the chest
    if (woman && look.head !== 'hijab') {
      const sway = swingHem({ ...p, phase: p.phase - 0.14 }) + walk * 2 + Math.sin(p.t * 2.4) * 0.9
      path(g, shade(cloth2, -0.22), () => { // a soft drape from the shoulder, with its end hanging behind
        g.moveTo(sh[0] - 7, sh[1]); g.quadraticCurveTo(sh[0] - 1, sh[1] + 10, sh[0] + 5, sh[1] - 2)
        g.quadraticCurveTo(sh[0] + 11, sh[1] + 16, sh[0] - 1, sh[1] + 16); g.quadraticCurveTo(sh[0] - 7, sh[1] + 15, sh[0] - 8, sh[1] + 9)
        g.quadraticCurveTo(sh[0] - 11, sh[1] + 22, sh[0] - 10 - sway, sh[1] + 36); g.lineTo(sh[0] - 16 - sway, sh[1] + 34)
        g.quadraticCurveTo(sh[0] - 13, sh[1] + 14, sh[0] - 7, sh[1])
      })
      line(g, [[sh[0] - 5, sh[1] + 4], [sh[0], sh[1] + 11], [sh[0] + 6, sh[1] + 5]], 0.8, shade(cloth2, 0.12)) // fold
    }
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
  const left = Math.max(6, Math.min(W - w - 6, x - w / 2)), bottom = 86
  g.translate(x, bottom); g.scale(k, k); g.translate(-x, -bottom)
  g.shadowColor = 'rgba(30,50,110,.22)'; g.shadowBlur = 9; g.shadowOffsetY = 3
  path(g, mine ? '#2f6bdc' : '#ffffff', () => g.roundRect(left, bottom - h, w, h, mine ? [14, 14, 14, 3] : [14, 14, 3, 14]))
  g.shadowColor = 'transparent'
  g.fillStyle = mine ? '#fff' : '#17264a'; g.textAlign = 'center'; g.textBaseline = 'middle'
  lines.forEach((l, i) => g.fillText(l, left + w / 2, bottom - h + 14.5 + i * 17))
  g.restore()
}

const mod = (v: number, m: number) => ((v % m) + m) % m

// The city is painted once into pictures and then only slid along, so it stays smooth on small phones
const CITY = 720, ROAD = 360, HORIZON = GROUND - 28
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
function sheet(w: number, h: number, dpr: number, paint: (g: G) => void) {
  const c = document.createElement('canvas')
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr)
  const g = c.getContext('2d')!
  g.scale(dpr, dpr); paint(g)
  return c
}
const box = (g: G, x: number, y: number, w: number, h: number, fill: string | CanvasGradient) => { g.fillStyle = fill; g.fillRect(x, y, w, h) }

function glass(g: G, x: number, y: number, w: number, h: number, r: () => number) {
  const sky = g.createLinearGradient(x, y, x + w, y + h)
  sky.addColorStop(0, '#a9d2ff'); sky.addColorStop(0.5, '#4f7fb8'); sky.addColorStop(1, '#23436e')
  box(g, x, y, w, h, sky)
  const roof = h * (0.5 + r() * 0.4) // the buildings across the street, mirrored in the pane
  box(g, x, y + roof, w, h - roof, 'rgba(38,48,66,.38)')
  if (r() < 0.25) path(g, 'rgba(255,240,215,.16)', () => { g.moveTo(x + w * 0.5, y); g.lineTo(x + w, y); g.lineTo(x + w * 0.3, y + h); g.lineTo(x, y + h); g.closePath() })
}
function window_(g: G, x: number, y: number, w: number, h: number, frame: string, r: () => number) {
  box(g, x - 1.5, y - 1.5, w + 3, h + 3, frame)
  glass(g, x, y, w, h, r)
  const inside = r() // curtains and blinds differ from window to window
  if (inside < 0.22) box(g, x, y, w * 0.4, h, ['#d9c7a8', '#b9665a', '#e9e4da'][Math.floor(inside * 13.6)])
  else if (inside > 0.84) box(g, x, y, w, h * (inside - 0.5), '#cfc9bb')
  line(g, [[x + w / 2, y], [x + w / 2, y + h]], 0.8, frame)
  box(g, x - 2.5, y + h + 1.5, w + 5, 2, '#d9d2c4')          // sill
  box(g, x - 1.5, y + h + 3.5, w + 3, 1.5, 'rgba(0,0,0,.18)') // its shadow
}
function building(g: G, x: number, w: number, h: number, kind: number, r: () => number) {
  const top = HORIZON - h
  const base = ['#a8503a', '#b9ac94', '#d9d3c7', '#5d82ad', '#99452f'][kind]
  box(g, x, top, w, h, base)
  if (kind === 0 || kind === 4) { // brick by brick
    for (let y = top, row = 0; y < HORIZON; y += 4, row++)
      for (let bx = x - (row % 2) * 4.5; bx < x + w; bx += 9) {
        const a = Math.max(x, bx), b = Math.min(x + w, bx + 8.2)
        if (b > a) box(g, a, y, b - a, 3.2, shade(base, r() * 0.34 - 0.18))
      }
  } else if (kind === 1) { // cut stone blocks
    for (let y = top, row = 0; y < HORIZON; y += 9, row++)
      for (let bx = x - (row % 2) * 8; bx < x + w; bx += 16) {
        const a = Math.max(x, bx), b = Math.min(x + w, bx + 15)
        if (b <= a) continue
        box(g, a, y, b - a, 8, shade(base, r() * 0.3 - 0.14))
        box(g, a, y, b - a, 1.2, 'rgba(255,255,255,.35)')
        box(g, a, y + 6.8, b - a, 1.2, 'rgba(60,45,30,.28)')
      }
  } else { // plaster and concrete
    for (let i = 0; i < w * h / 14; i++) box(g, x + r() * (w - 1), top + r() * (h - 1), 1, 1, r() < 0.5 ? 'rgba(255,255,255,.22)' : 'rgba(40,40,50,.14)')
  }
  if (kind === 3) { // glass tower
    for (let y = top + 5; y < HORIZON - 68; y += 14) for (let wx = x + 4; wx + 12 <= x + w - 2; wx += 13) glass(g, wx, y, 12, 12.5, r)
  } else {
    const cols = Math.floor((w - 8) / 17), gap = (w - cols * 10) / (cols + 1)
    for (let y = top + 12; y < HORIZON - 74; y += 21) {
      for (let i = 0; i < cols; i++) window_(g, x + gap + i * (10 + gap), y, 10, 12, kind === 2 ? '#6d6a66' : '#efe9dc', r)
      if (kind === 2) { box(g, x, y + 16, w, 2.5, '#b7b0a3'); box(g, x, y + 18.5, w, 1.5, 'rgba(0,0,0,.15)') }
    }
  }
  if (kind === 2 || kind === 4 || kind === 0) { // balconies with railings
    for (let y = top + 12 + 21; y < HORIZON - 84; y += 42) {
      const bx = x + 5 + r() * (w - 36), bw = 26
      box(g, bx, y + 14, bw, 3, '#d6d0c4'); box(g, bx + 1, y + 17, bw, 2.5, 'rgba(0,0,0,.28)')
      for (let rx = bx + 1; rx < bx + bw; rx += 3) box(g, rx, y + 6, 0.8, 8, '#2b3038')
      box(g, bx, y + 5, bw, 1.3, '#2b3038')
      if (r() < 0.6) { oval(g, bx + 5, y + 10, 3.6, 3.4, '#3f7d46'); oval(g, bx + 7, y + 8, 2.6, 2.4, '#5a9a52'); box(g, bx + 3, y + 11, 5, 3, '#9a5636') }
    }
  }
  // weathering: rain streaks and the odd air-conditioner
  for (let i = 0; i < 9; i++) {
    const sx = x + 2 + r() * (w - 5), sy2 = top + 4 + r() * (h - 104), len = 8 + r() * 26
    const drip = g.createLinearGradient(0, sy2, 0, sy2 + len)
    drip.addColorStop(0, 'rgba(50,40,30,.2)'); drip.addColorStop(1, 'rgba(50,40,30,0)')
    box(g, sx, sy2, 0.8 + r() * 1.6, len, drip)
  }
  if (kind !== 3 && r() < 0.8) { const ay = top + 27 + r() * 30; box(g, x + w - 12, ay, 9, 6, '#d5d8da'); box(g, x + w - 11, ay + 2, 7, 0.8, '#7d838a'); box(g, x + w - 12, ay + 6, 9, 1.5, 'rgba(0,0,0,.25)') }
  if (r() < 0.5) { box(g, x + 8, top - 15, 13, 11, '#5b6470'); box(g, x + 8, top - 15, 13, 2, '#8a939e'); line(g, [[x + 28, top - 4], [x + 28, top - 22]], 0.8, '#4a505c') }
  if (r() < 0.65) { // rain pipe
    const px = x + 2 + (r() < 0.5 ? 0 : w - 7)
    box(g, px, top + 3, 2, h - 64, '#6f7276'); box(g, px + 2, top + 3, 1, h - 64, 'rgba(0,0,0,.22)')
    for (let y = top + 10; y < HORIZON - 64; y += 22) box(g, px - 0.8, y, 3.6, 2, '#4d5055')
  }
  path(g, shade(base, -0.42), () => { g.moveTo(x, top); g.lineTo(x - 7, top + 7); g.lineTo(x - 7, HORIZON); g.lineTo(x, HORIZON); g.closePath() })
  for (let y = top + 16; y < HORIZON - 68; y += 21) path(g, 'rgba(170,205,240,.55)', () => { g.moveTo(x - 5.5, y + 2.5); g.lineTo(x - 2, y - 1); g.lineTo(x - 2, y + 9); g.lineTo(x - 5.5, y + 12.5); g.closePath() })
  box(g, x, HORIZON - 5, w, 5, 'rgba(10,10,20,.3)') // darker where the wall meets the ground
  // roof line
  box(g, x - 2, top - 4, w + 4, 5, '#cfc7b6'); box(g, x - 2, top + 1, w + 4, 2, 'rgba(0,0,0,.22)')
  box(g, x - 2, top - 4, w + 4, 1.2, '#fff3d4')
  // ground floor: shop with glass front and cloth awning
  const sy = HORIZON - 58
  box(g, x + 2, sy, w - 4, 58, '#4a3a30')
  glass(g, x + 5, sy + 15, w - 28, 37, r); box(g, x + 5, sy + 52, w - 28, 6, '#6e655c') // display window on its plinth
  line(g, [[x + 5 + (w - 28) / 2, sy + 15], [x + 5 + (w - 28) / 2, sy + 52]], 1, '#3a2f28')
  box(g, x + w - 21, sy + 13, 17, 45, '#6b4b32'); glass(g, x + w - 18, sy + 17, 11, 20, r); box(g, x + w - 8, sy + 39, 1.6, 4, '#e8c46a') // door
  for (let i = 0, sx = x + 9; sx < x + w - 30; sx += 9, i++) // dim goods behind the glass
    box(g, sx, sy + 40 - (i % 3) * 4, 6, 12 + (i % 3) * 4, ['rgba(120,70,45,.4)', 'rgba(210,170,110,.35)', 'rgba(40,60,80,.4)'][i % 3])
  const under = g.createLinearGradient(0, sy + 10, 0, sy + 30)
  under.addColorStop(0, 'rgba(10,12,24,.55)'); under.addColorStop(1, 'rgba(10,12,24,0)')
  box(g, x + 2, sy + 10, w - 4, 20, under)
  const aw = ['#c9463d', '#2f7d5f', '#2d5fae', '#c98a2b'][Math.floor(r() * 4)]
  for (let i = 0, ax = x + 1; ax < x + w - 1; ax += 7, i++) {
    const a = Math.min(7, x + w - 1 - ax), fill = i % 2 ? '#f4efe4' : aw
    box(g, ax, sy, a, 10, fill); oval(g, ax + a / 2, sy + 10, a / 2, 2.4, fill)
  }
  box(g, x + 1, sy + 12.5, w - 2, 3, 'rgba(0,0,0,.2)')
  // warm sunlight on the right side, shade on the left
  const sun = g.createLinearGradient(x, 0, x + w, 0)
  sun.addColorStop(0, 'rgba(20,28,60,.28)'); sun.addColorStop(0.45, 'rgba(20,28,60,0)'); sun.addColorStop(1, 'rgba(255,198,110,.28)')
  box(g, x, top, w, h, sun)
  box(g, x + w - 1.5, top, 1.5, h, 'rgba(255,232,180,.75)')
}

function paintCity(g: G) {
  const r = seeded(77)
  let x = 0, i = 0
  while (x < CITY) {
    const w = Math.min(CITY - x, 54 + Math.floor(r() * 28))
    if (w < 40) break
    building(g, x + 8, w - 10, 130 + Math.floor(r() * 62), [0, 1, 3, 2, 4, 1, 0, 3][i++ % 8], r)
    x += w
  }
  // air between the camera and the street: less contrast than the people in front
  g.globalCompositeOperation = 'source-atop'
  const air = g.createLinearGradient(0, 60, 0, HORIZON)
  air.addColorStop(0, 'rgba(182,206,240,.3)'); air.addColorStop(1, 'rgba(226,228,232,.36)')
  box(g, 0, 0, CITY, HORIZON, air)
  g.globalCompositeOperation = 'source-over'
}
function soften(img: HTMLCanvasElement, blur: number) {
  return sheet(img.width, img.height, 1, (g) => { g.filter = `blur(${blur}px)`; g.drawImage(img, 0, 0) })
}
function paintSkyline(g: G) {
  const r = seeded(19)
  // farthest towers, almost lost in the air, and everything far away slightly out of focus
  g.filter = 'blur(1.1px)'
  for (let x = 12; x < CITY - 30; x += 58) box(g, x, HORIZON - 125 - r() * 70, 27, 200, 'rgba(176,196,226,.6)')
  g.filter = 'blur(0.5px)'
  for (let x = 0; x < CITY; x += 45) {
    const h = 90 + r() * 100
    box(g, x + 2, HORIZON - h, 38, h, r() < 0.5 ? '#aabdd8' : '#bbcce2')
    for (let y = HORIZON - h + 7; y < HORIZON - 20; y += 10) for (let wx = x + 7; wx < x + 36; wx += 9) box(g, wx, y, 4, 5, r() < 0.2 ? '#fff0c4' : '#d6e4f7')
  }
}
// Pavement, kerb and a bitumen road with stone chips
function paintRoad(g: G) {
  const r = seeded(5), top = HORIZON
  box(g, 0, top, ROAD, 13, '#b8b0a4')
  for (let x = 0; x < ROAD; x += 18) { line(g, [[x + 5, top], [x, top + 13]], 0.8, '#8f877b'); box(g, x + 2, top + 1, 14, 1, 'rgba(255,255,255,.35)') }
  for (let x = 0; x < ROAD; x += 24) { box(g, x, top + 13, 12, 5, '#c9a956'); box(g, x + 12, top + 13, 12, 5, '#45464a') }
  box(g, 0, top + 13, ROAD, 1.2, 'rgba(255,255,255,.55)')
  const y0 = top + 18
  const tar = g.createLinearGradient(0, y0, 0, H)
  tar.addColorStop(0, '#66676b'); tar.addColorStop(1, '#45464b')
  box(g, 0, y0, ROAD, H - y0, tar)
  for (let i = 0; i < 3200; i++) {
    const near = r(), size = 0.35 + near * 0.75 // stones look bigger close to us
    box(g, r() * (ROAD - 2), y0 + near * (H - y0 - 1), size, size * 0.6, ['rgba(190,188,182,.22)', 'rgba(20,20,24,.28)', 'rgba(150,146,138,.18)'][i % 3])
  }
  // tyre marks, repaired patches, cracks and a drain
  for (const y of [y0 + 9, H - 22]) box(g, 0, y, ROAD, 4.5, 'rgba(8,8,10,.2)')
  for (const [px, py, pw] of [[46, y0 + 6, 38], [214, H - 19, 52]]) path(g, 'rgba(30,31,36,.28)', () => { g.moveTo(px, py); g.lineTo(px + pw, py + 1); g.lineTo(px + pw - 4, py + 9); g.lineTo(px + 3, py + 8); g.closePath() })
  for (let c = 1; c < 5; c += 2) {
    let cx = 25 + c * 68 + r() * 20, cy = y0 + 3 + r() * 10
    const pts: V[] = [[cx, cy]]
    for (let i = 0; i < 6; i++) { cx += r() * 10 - 3; cy += r() * 5; pts.push([cx, Math.min(H - 2, cy)]) }
    line(g, pts, 0.5, 'rgba(15,15,18,.45)')
  }
  box(g, 150, top + 19, 22, 5, '#15161a')
  for (let x = 152; x < 171; x += 4) box(g, x, top + 19.5, 1.6, 4, '#6d7077')
  for (let x = 0; x < ROAD; x += 72) {
    box(g, x + 10, H - 10, 38, 3.2, 'rgba(244,240,222,.85)')
    for (let i = 0; i < 9; i++) box(g, x + 10 + r() * 37, H - 10 + r() * 2.6, 1, 0.6, 'rgba(45,46,52,.6)') // worn paint
  }
  // pavement stones are never all the same colour
  for (let x = 0; x < ROAD; x += 18) box(g, x + 4, top + 2, 13, 10, r() < 0.5 ? `rgba(90,70,50,${r() * 0.22})` : `rgba(255,250,235,${r() * 0.25})`)
}

// Soft noise, used to shape the clouds
function noise(seed: number) {
  const at = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return n - Math.floor(n) }
  const one = (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j)
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
  }
  return (x: number, y: number) => one(x, y) * 0.52 + one(x * 2.1, y * 2.1) * 0.26 + one(x * 4.3, y * 4.3) * 0.14 + one(x * 8.7, y * 8.7) * 0.08
}
// A cloud with an uneven edge, bright where the sun reaches it and grey underneath
function cloud(seed: number, w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d')!, img = g.createImageData(w, h), f = noise(seed)
  const density = (x: number, y: number) => {
    const dx = (x / w - 0.5) * 2, dy = (y / h - 0.58) * (y / h > 0.58 ? 3.1 : 2.1)
    return f(x / 34, y / 26) * 1.5 - (dx * dx + dy * dy) * 0.85 - 0.22
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = density(x, y)
    if (d <= 0) continue
    const light = Math.max(0, Math.min(1, 0.62 + (d - density(x + 9, y - 11)) * 1.2 - (y / h - 0.5) * 0.7))
    const o = (y * w + x) * 4
    img.data[o] = 182 + light * 73; img.data[o + 1] = 194 + light * 60; img.data[o + 2] = 214 + light * 36
    img.data[o + 3] = Math.min(1, d * 2.6) * 240
  }
  g.putImageData(img, 0, 0)
  return c
}

type Flyer = { y: number; size: number; speed: number; start: number; beat: number; glide: number }
const FLYERS: Flyer[] = [
  { y: 40, size: 1, speed: 17, start: 30, beat: 7.5, glide: 0.31 }, { y: 58, size: 0.6, speed: 9, start: 210, beat: 9.2, glide: 0.47 },
  { y: 27, size: 0.45, speed: 6, start: 330, beat: 10.4, glide: 0.23 }, { y: 74, size: 0.75, speed: -12, start: 120, beat: 8.3, glide: 0.39 },
  { y: 50, size: 0.38, speed: -5, start: 420, beat: 11, glide: 0.53 },
]
function flyingBird(g: G, f: Flyer, t: number) {
  const x = mod(f.start + t * f.speed + Math.sin(t * 0.5 + f.start) * 11, 500) - 70 // speeds up and slows down
  const y = f.y + Math.sin(t * 0.6 + f.start) * 7
  const gliding = Math.sin(t * f.glide * 2 + f.start) > 0.25
  const lift = gliding ? 0.35 + Math.sin(t * 1.3 + f.start) * 0.08 : Math.sin(t * f.beat + f.start)
  g.save(); g.translate(x, y); g.scale(f.size * (f.speed < 0 ? -1 : 1), f.size)
  // seen from far below: two long, thin, pointed wings and a small body
  const wing = (side: 1 | -1, color: string) => path(g, color, () => {
    const tx = side * 12, ty = -lift * 8 + (side < 0 ? 0 : 1)
    g.moveTo(2, 0); g.quadraticCurveTo(side * 6, -lift * 8 - 3, tx, ty)
    g.quadraticCurveTo(side * 5, -lift * 4, -2, 1); g.closePath()
  })
  wing(-1, 'rgba(62,62,70,.7)'); wing(1, 'rgba(48,46,52,.85)')
  oval(g, 0, 0.5, 4.2, 1.3, '#38343a'); oval(g, 3.8, 0, 1.5, 1.2, '#38343a')
  path(g, '#38343a', () => { g.moveTo(-3, 0); g.lineTo(-7.5, -0.8); g.lineTo(-7, 1.8); g.closePath() })
  g.restore()
}
// A small bird resting on a branch: looks about, shuffles, now and then flicks a wing
function perched(g: G, x: number, y: number, t: number, seed: number, face: 1 | -1) {
  const beat = (t + seed * 3.7) % 6.3
  const look = Math.sin(t * 0.9 + seed) > 0.35 ? -1 : 1
  const flick = beat < 0.45 ? Math.abs(Math.sin(beat * 21)) : 0
  const hop = beat > 3.1 && beat < 3.4 ? Math.sin((beat - 3.1) / 0.3 * Math.PI) * 1.6 : 0
  g.save(); g.translate(x, y - hop); g.scale(face, 1)
  line(g, [[-1, -2], [-1, 0]], 0.7, '#3a2a1e'); line(g, [[2, -2], [2, 0]], 0.7, '#3a2a1e')
  path(g, '#3d2f24', () => { g.moveTo(-3, -5); g.lineTo(-11, -2.4); g.lineTo(-10, -0.8); g.lineTo(-2.5, -2.5); g.closePath() })
  oval(g, 0, -5.4, 5.2, 3.7, '#7b5c42', -0.22); oval(g, 1.4, -4, 3.6, 2.4, '#d6c2a4', -0.2)
  oval(g, -0.8, -6.2 - flick * 2.6, 4, 2.1, '#4f3a29', -0.3 - flick * 0.9)
  const hx = 3.6 + (look < 0 ? -0.8 : 0), hy = -9.2
  oval(g, hx, hy, 2.8, 2.6, '#5d4330')
  path(g, '#c99a3f', () => { g.moveTo(hx + look * 2.3, hy - 0.8); g.lineTo(hx + look * 5, hy + 0.1); g.lineTo(hx + look * 2.3, hy + 0.9); g.closePath() })
  oval(g, hx + look * 0.9, hy - 0.5, 0.65, 0.65, '#0d0a08')
  g.restore()
}

// Bunches of single leaves, painted once and then moved by the wind
const LEAF = [
  ['#1f4a2a', '#2f6a35', '#4d8a3e', '#86ad4c'], // broad dark leaves
  ['#2c5a2e', '#47823a', '#6da548', '#a9c860'], // light small leaves
  ['#1f4d33', '#326b3c', '#b8402a', '#e36a36'], // flowering tree
]
function bunch(kind: number, variant: number, dpr: number) {
  return sheet(46, 36, dpr, (g) => {
    const r = seeded(101 + kind * 17 + variant * 5), colors = LEAF[kind]
    for (let i = 0; i < 230; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r())
      const x = 23 + Math.cos(a) * d * 19, y = 18 + Math.sin(a) * d * 14
      const sunny = (x - 23) / 38 - (y - 18) / 24 + r() * 0.7 // upper right faces the sun
      const c = colors[Math.max(0, Math.min(3, Math.floor((sunny + 0.35) * 3)))]
      const len = kind === 1 ? 1.9 : 2.5, turn = r() * Math.PI
      oval(g, x - 0.7, y + 0.9, len, len * 0.46, 'rgba(8,26,14,.45)', turn) // shade cast on the leaf below
      oval(g, x, y, len, len * 0.46, c, turn)
    }
    if (variant > 2) { g.globalCompositeOperation = 'source-atop'; box(g, 0, 0, 46, 36, 'rgba(6,24,30,.34)') } // shaded side
  })
}
type Clump = { dx: number; dy: number; v: number; ph: number }
function crown(kind: number): Clump[] {
  const r = seeded(55 + kind * 31), out: Clump[] = []
  const shape = [{ cy: -100, rx: 29, ry: 25, n: 17 }, { cy: -92, rx: 17, ry: 43, n: 17 }, { cy: -96, rx: 37, ry: 17, n: 16 }][kind]
  for (let i = 0; i < shape.n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r())
    out.push({ dx: Math.cos(a) * d * shape.rx, dy: shape.cy + Math.sin(a) * d * shape.ry, v: i % 3, ph: r() * 6.3 })
  }
  return out.sort((a, b) => b.dy - a.dy)
}
const CROWNS = [crown(0), crown(1), crown(2)]
function tree(g: G, art: Art, x: number, y: number, kind: number, t: number) {
  const wind = 0.7 + 0.5 * Math.sin(t * 0.37 + kind * 2) + 0.25 * Math.sin(t * 1.1 + kind)
  // dappled shade on the pavement
  softSpot(g, x - 30, y + 3, 52, 9, 0.34)
  for (let i = 0; i < 12; i++) oval(g, x - 34 + Math.sin(i * 2.7) * 27 + Math.sin(t * 1.2 + i) * wind, y + 3 + Math.cos(i * 1.9) * 5, 7 - (i % 4), 1.9, 'rgba(20,30,20,.18)') // dappled shade
  softSpot(g, x, y + 1, 11, 3.5, 0.6)
  const bark = '#5d4331'
  bone(g, [x, y], [x + 1, y - 46], 4.6, 3.2, bark)
  CROWNS[kind].forEach((c, i) => {
    if (i % 4 === 0) bone(g, [x + 1, y - 44 - (i % 3) * 5], [x + c.dx * 0.8 + Math.sin(t * 1.4 + c.ph) * wind, y + c.dy * 0.95], 2.2, 0.7, bark)
  })
  for (let i = 0; i < 5; i++) line(g, [[x - 2.5 + i * 1.2, y - 3 - i * 4], [x - 1.8 + i * 1.1, y - 13 - i * 6]], 0.5, 'rgba(25,15,8,.5)')
  CROWNS[kind].forEach((c, i) => {
    const high = -c.dy / 120
    const sway = Math.sin(t * 1.5 + c.ph) * 1.5 * wind * high
    const cx = x + c.dx + sway, cy = y + c.dy + Math.sin(t * 2.1 + c.ph) * 0.5 * wind
    const v = c.dy - c.dx * 0.6 > -88 ? c.v + 3 : c.v // lower left is turned away from the sun
    if (i % 4) { g.drawImage(art.leaves[kind][v], cx - 27, cy - 21, 54, 42); return }
    // some bunches also turn in the wind (turning all of them is too heavy for small phones)
    g.save(); g.translate(cx, cy); g.rotate(Math.sin(t * 2.6 + c.ph) * 0.06 * wind)
    g.drawImage(art.leaves[kind][v], -27, -21, 54, 42)
    g.restore()
  })
  g.save(); g.globalCompositeOperation = 'lighter' // sunlight coming through the leaves
  for (let i = 0; i < 6; i++) {
    const c = CROWNS[kind][(i * 5 + 3) % CROWNS[kind].length]
    const k = 0.5 + 0.5 * Math.sin(t * 1.9 + i * 1.7)
    oval(g, x + c.dx + Math.sin(t + i) * 3, y + c.dy - 4, 2.4, 2.4, `rgba(255,232,150,${0.05 + k * 0.17})`)
  }
  g.restore()
  for (let i = 0; i < 2; i++) { // a loose leaf drifting down
    const f = mod(t * 0.13 + i * 0.5 + kind * 0.3, 1)
    oval(g, x + (i ? -22 : 24) + Math.sin(f * 11 + i) * 8 - f * 14, y - 70 + f * 72, 2.6, 1.1, LEAF[kind][2], f * 12)
  }
  // a twig with a bird on it, clear of the leaves
  const side = kind === 1 ? -1 : 1, bx = x + side * 25, by = y - 52 + Math.sin(t * 1.3 + kind) * 0.7 * wind
  bone(g, [x + side * 2, y - 40], [bx + side * 9, by], 2, 0.8, bark)
  for (let i = 0; i < 7; i++) { // single leaves growing from the end of the twig
    const lx = bx + side * (2 + i * 1.2), ly = by + (i % 2 ? -2.2 : 1.8) + Math.sin(t * 2.3 + i) * 0.4 * wind
    oval(g, lx, ly, 2.5, 1.2, LEAF[kind][i % 2 ? 2 : 1], side * (i % 2 ? -0.6 : 0.6))
  }
  perched(g, bx, by + 0.5, t, kind * 2 + 1, side === 1 ? -1 : 1)
}

// People further back: their own pace, some in pairs, some on the phone, two stopped for a chat
const ELDER: Look = { g: 'm', skin: '#b07a58', hair: '#c9c6c2', top: '#8b8f98', pants: '#4a4540', head: 'cap', beard: true }
type Passer = { x: number; v: number; s: number; y: number; look: Look; mode?: 'chat' | 'gaze'; act?: Act }
const PASSERS: Passer[] = [
  { x: 20, v: 22, s: 0.58, y: 11, look: MEN[0], act: 'bag' }, { x: 34, v: 22, s: 0.55, y: 9, look: WOMEN[1] },
  { x: 210, v: -15, s: 0.56, y: 7, look: ELDER, act: 'tea' }, { x: 330, v: -27, s: 0.6, y: 13, look: WOMEN[2], act: 'phone' },
  { x: 430, v: 0, s: 0.52, y: 3, look: MEN[3], mode: 'chat' }, { x: 449, v: 0, s: 0.52, y: 3.2, look: WOMEN[3], mode: 'chat' },
  { x: 540, v: 17, s: 0.54, y: 5, look: MEN[2], mode: 'gaze' }, { x: 300, v: 0, s: 0.52, y: 2, look: WOMEN[0], act: 'sit' }, { x: 120, v: -19, s: 0.4, y: 6, look: WOMEN[0] },
  { x: 134, v: -19, s: 0.55, y: 5.8, look: MEN[1] },
].sort((a, b) => a.y - b.y) as Passer[]
function passers(g: G, far: number, t: number) {
  flat = true
  PASSERS.forEach((q, i) => {
    const x = mod(q.x + q.v * t - far, 660) - 120
    if (x < -40 || x > W + 40) return
    const dir: 1 | -1 = q.v > 0 ? 1 : q.v < 0 ? -1 : q.look.g === 'm' ? 1 : -1
    const ground = HORIZON + q.y
    g.save(); g.translate(x, ground); g.scale(q.s, q.s); g.translate(-x, -GROUND)
    groundShadow(g, x)
    if (q.act === 'sit') bench(g, x, dir)
    const person_: Pose = {
      x, dir, look: q.look, t: t + i * 1.9, phase: Math.abs(q.v) * t / (60 * q.s) + i * 0.31, walk: q.v ? 1 : 0,
      hug: 0, bow: 0, nod: q.mode === 'chat' ? Math.max(0, Math.sin(t * 2 + i * 3)) * 0.6 : 0, wave: 0,
      shake: q.mode === 'gaze' ? Math.sin(t * 0.8) : 0, act: q.act, busy: 1, sit: q.act === 'sit' ? 1 : 0,
      talk: q.mode === 'chat' && Math.sin(t * 0.9) * (i % 2 ? 1 : -1) > 0,
    }
    for (const layer of ['back', 'body', 'front'] as const) person(g, person_, layer)
    g.restore()
  })
  flat = false
}

type Art = { sky: HTMLCanvasElement; city: HTMLCanvasElement; road: HTMLCanvasElement; clouds: HTMLCanvasElement[]; leaves: HTMLCanvasElement[][]; grade: HTMLCanvasElement; heaven: HTMLCanvasElement }
function slide(g: G, img: HTMLCanvasElement, width: number, offset: number, top = 0, bottom = H) {
  const k = img.height / H
  for (let x = -mod(offset, width); x < W; x += width) g.drawImage(img, 0, top * k, img.width, (bottom - top) * k, x, top, width + 0.5, bottom - top)
}
function paintHeaven(g: G) {
  const sky = g.createLinearGradient(0, 0, 0, HORIZON)
  sky.addColorStop(0, '#4f88cf'); sky.addColorStop(0.45, '#8fbbe6'); sky.addColorStop(0.78, '#cfdeeb'); sky.addColorStop(1, '#eadfce')
  g.fillStyle = sky; g.fillRect(0, 0, W, H)
  // sun with its glow
  const glow = g.createRadialGradient(312, 34, 4, 312, 34, 120)
  glow.addColorStop(0, 'rgba(255,255,244,1)'); glow.addColorStop(0.09, 'rgba(255,250,222,.97)'); glow.addColorStop(0.15, 'rgba(255,236,176,.62)'); glow.addColorStop(0.3, 'rgba(255,220,140,.45)'); glow.addColorStop(1, 'rgba(255,220,140,0)')
  g.fillStyle = glow; g.fillRect(150, 0, W - 150, 170)
}
function street(g: G, art: Art, far: number, t: number) {
  g.drawImage(art.heaven, 0, 0, W, H)
  // clouds drift slowly, each at its own pace
  ;[[20, 6, 150, 1.6], [190, 34, 118, 1.1], [330, 2, 96, 0.8], [110, 66, 84, 0.55], [420, 52, 130, 1.35]].forEach(([x0, y, w, v], i) => {
    const x = mod(x0 + t * v - far * 0.03, 560) - 150
    g.globalAlpha = i === 3 ? 0.75 : 0.95
    g.drawImage(art.clouds[i % art.clouds.length], x, y, w, w * 0.45)
  })
  g.globalAlpha = 1
  for (const f of FLYERS) flyingBird(g, f, t)
  slide(g, art.sky, CITY, far * 0.1, 40, HORIZON)
  const haze = g.createLinearGradient(0, HORIZON - 110, 0, HORIZON)
  haze.addColorStop(0, 'rgba(226,232,238,0)'); haze.addColorStop(1, 'rgba(226,232,238,.6)')
  g.fillStyle = haze; g.fillRect(0, HORIZON - 110, W, 110)
  slide(g, art.city, CITY, far * 0.34, 0, HORIZON)
  // glints where the sun bounces off window glass
  for (let i = 0; i < 3; i++) {
    const k = Math.max(0, Math.sin(t * 1.1 + i * 2.3) - 0.6) * 2.5
    if (!k) continue
    const x = mod(i * 197 + 40 - far * 0.34, 520) - 60, y = 128 + ((i * 47) % 40)
    const spot = g.createRadialGradient(x, y, 0, x, y, 6)
    spot.addColorStop(0, `rgba(255,248,225,${0.7 * k})`); spot.addColorStop(1, 'rgba(255,248,225,0)')
    g.fillStyle = spot; g.fillRect(x - 6, y - 6, 12, 12)
  }
  slide(g, art.road, ROAD, far, HORIZON, H)
  for (let i = 0; i < 3; i++) { // trees and lamp posts at the edge of the pavement, moving with the ground
    const x = mod(i * 220 - far + 40, 660) - 90, y = HORIZON + 6
    tree(g, art, x, y, i, t)
    line(g, [[x + 110, y], [x + 110, y - 96], [x + 121, y - 96]], 2.4, '#3d4458'); line(g, [[x + 111, y - 4], [x + 111, y - 94]], 0.6, 'rgba(255,225,180,.3)')
    oval(g, x + 122, y - 94.5, 4.8, 2.6, '#444b5c'); oval(g, x + 122, y - 93, 3.4, 1.5, '#c3cdd6') // switched off in daylight
    softSpot(g, x + 82, y + 1.5, 32, 2.2, 0.38); softSpot(g, x + 110, y + 0.5, 5, 2, 0.5)
  }
  // the sun shining back from the road
  g.save(); g.translate(262, H - 14); g.scale(1, 0.16)
  const shine = g.createRadialGradient(0, 0, 4, 0, 0, 120)
  shine.addColorStop(0, 'rgba(255,214,140,.34)'); shine.addColorStop(1, 'rgba(255,214,140,0)')
  oval(g, 0, 0, 120, 120, shine as unknown as string)
  g.restore()
}
// One sun, high on the right: every shadow is soft, darkest where something touches the ground, and falls to the left
let spot: HTMLCanvasElement | null = null // painted once, then only stretched and faded
function softSpot(g: G, x: number, y: number, rx: number, ry: number, a: number) {
  spot ??= sheet(64, 64, 1, (s) => {
    const fade = s.createRadialGradient(32, 32, 0, 32, 32, 32)
    fade.addColorStop(0, 'rgba(6,8,16,1)'); fade.addColorStop(0.55, 'rgba(6,8,16,.65)'); fade.addColorStop(1, 'rgba(6,8,16,0)')
    box(s, 0, 0, 64, 64, fade)
  })
  const before = g.globalAlpha
  g.globalAlpha = before * a
  g.drawImage(spot, x - rx, y - ry, rx * 2, ry * 2)
  g.globalAlpha = before
}
function groundShadow(g: G, x: number, k = 1) {
  softSpot(g, x - 24 * k, GROUND + 4 * k, 44 * k, 6.5 * k, 0.4)
  softSpot(g, x + k, GROUND + 2 * k, 17 * k, 4 * k, 0.55)
}
function bench(g: G, x: number, dir: 1 | -1) {
  g.save(); g.translate(x, 0); g.scale(dir, 1)
  softSpot(g, -8, GROUND + 2, 44, 5, 0.4)
  for (const bx of [-22, 8]) { line(g, [[bx, GROUND], [bx, GROUND - 32]], 3, '#2d3038'); line(g, [[bx + 12, GROUND], [bx + 10, GROUND - 32]], 3, '#2d3038') }
  for (const [y, w] of [[-34, 5], [-48, 4], [-56, 4]]) {
    const left = y === -34 ? -26 : -28, wide = y === -34 ? 50 : 12
    g.fillStyle = '#8a5a34'; g.fillRect(left, GROUND + y, wide, w)
    g.fillStyle = 'rgba(255,220,170,.45)'; g.fillRect(left, GROUND + y, wide, 1.2)
  }
  line(g, [[-22, GROUND - 32], [-24, GROUND - 58]], 3, '#2d3038')
  g.restore()
}
// The same warm sunlight and gently darker corners over the whole picture
function paintGrade(g: G) {
  const warm = g.createRadialGradient(312, 34, 20, 312, 34, 340)
  warm.addColorStop(0, 'rgba(255,205,120,.17)'); warm.addColorStop(1, 'rgba(255,205,120,0)')
  box(g, 0, 0, W, H, warm)
  const edge = g.createRadialGradient(W / 2, H * 0.55, H * 0.45, W / 2, H * 0.55, W * 0.72)
  edge.addColorStop(0, 'rgba(10,18,40,0)'); edge.addColorStop(1, 'rgba(10,18,40,.3)')
  box(g, 0, 0, W, H, edge)
}

export default function WalkScene(props: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef(props)
  live.current = props

  useEffect(() => {
    const c = ref.current!
    const g = c.getContext('2d')!
    let dpr = Math.max(1.5, Math.min(2, window.devicePixelRatio || 1))
    let frames = 0, spent = 0
    c.width = W * dpr; c.height = H * dpr
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const art: Art = { sky: sheet(CITY, H, dpr, paintSkyline), city: soften(sheet(CITY, H, dpr, paintCity), 0.5 * dpr), road: sheet(ROAD, H, dpr, paintRoad),
      clouds: [cloud(3, 300, 135), cloud(11, 300, 135), cloud(29, 300, 135)],
      leaves: [0, 1, 2].map((k) => [0, 1, 2, 3, 4, 5].map((v) => bunch(k, v, dpr))),
      grade: sheet(W, H, dpr, paintGrade), heaven: sheet(W, H, dpr, paintHeaven),
    }

    type Step = 'idle' | 'walk' | 'ask' | 'no' | 'bye' | 'yes' | 'meet'
    let step: Step = 'idle', t = 0, clock = 0, far = 0, phase = 0, walk = 0, n = 0, told = false
    let npcX = W + 40, oldX = -200
    let npc = WOMEN[0], old = MEN[0]
    // what the person ahead is doing; walkers come towards us at their own pace
    const ACTS: Act[] = ['phone', 'stroll', 'paper', 'sit', 'bag', 'tea']
    const TALL = [1, 0.95, 1.03, 0.97, 1.02, 0.96]
    const walks = (a: Act) => a === 'stroll' || a === 'bag'
    let npcPhase = 0, npcWalk = 0, oldPhase = 0, oldN = 0, deep = 0, busy = 1, sitting = 0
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
    // the movement is always worked out in equal small steps, so a slow phone does not make it jump
    const STEP = 1 / 60
    let pending = 0
    // Buttons come first: the picture is drawn only part of the time, and waits while a finger touches the screen
    let nextDraw = 0, held = 0, drawnAt = 0
    const hold = () => { held = performance.now() + 400 }
    window.addEventListener('pointerdown', hold, { capture: true, passive: true })
    window.addEventListener('pointerup', hold, { capture: true, passive: true })
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      // how long the last picture really took shows when the next screen refresh arrives: rest twice that long
      if (drawnAt) { nextDraw = Math.max(nextDraw, now + (now - drawnAt) * 2 - 17); drawnAt = 0 }
      if (now < held || now < nextDraw) return
      const began = performance.now()
      const calm = !live.current.searching && !live.current.found
      const gap = (now - last) / 1000
      last = now; pending += Math.min(0.1, gap)
      // a phone that stays under about 40 pictures a second gets a slightly softer picture instead of a jerky one
      if (!calm && gap < 0.5) { spent += gap; frames++ }
      if (frames === 30) {
        if (spent / frames > 0.06 && dpr > 1.5) {
          dpr = 1.5
          c.width = W * dpr; c.height = H * dpr
          g.setTransform(dpr, 0, 0, dpr, 0, 0)
        }
        frames = 0; spent = 0
      }
      const L = live.current
      for (; pending >= STEP; pending -= STEP) {
      const dt = STEP
      t += dt; clock += dt
      if (!L.searching && !L.found) { if (step !== 'idle') { to('idle'); oldX = -200 } }
      else if (step === 'idle') { npc = pick(); npcX = W + 30; told = false; busy = 1; sitting = ACTS[n % 6] === 'sit' ? 1 : 0; to('walk') }

      walk += ((step === 'walk' ? 1 : 0) - walk) * Math.min(1, dt * 7)
      // the ground moves exactly as fast as the foot that stands on it, so feet do not slide
      const cycle = L.found ? 0.8 : 1.05
      if (walk > 0.02) {
        phase += dt / cycle
        const d = dt * (STRIDE / (STANCE * cycle)) * walk
        far += d; oldX -= d
        if (step === 'walk') {
          npcX -= d
          if (walks(ACTS[n % 6])) { npcX -= 15 * dt; npcPhase += 15 * dt / 60 }
          if (npcX <= HERO_X + MEET) { npcX = HERO_X + MEET; to('ask') }
        }
      }
      if (step === 'ask' && t > 1.7) to(L.found && (!L.peer || npc.g === L.peer) ? 'yes' : 'no')
      if (step === 'no' && t > 1.5) to('bye')
      if (step === 'bye' && t > 1) { old = npc; oldX = npcX; oldN = n; oldPhase = npcPhase; deep = 0; n++; npc = pick(); npcX = W + 40; busy = 1; sitting = ACTS[n % 6] === 'sit' ? 1 : 0; to('walk') }
      if (step === 'yes' && t > 1.3) to('meet')
      if (step === 'meet' && t > 3.4 && !told) { told = true; L.onMet() }

      // they stop what they are doing to answer, and stand up if they were sitting
      const answering = step !== 'walk' && step !== 'idle'
      busy += ((answering ? 0 : 1) - busy) * Math.min(1, dt * 5)
      if (answering) sitting = Math.max(0, sitting - dt * 2.2)
      npcWalk += ((step === 'walk' && walks(ACTS[n % 6]) ? 1 : 0) - npcWalk) * Math.min(1, dt * 7)
      // whoever said no goes back to it; walkers carry on their way, passing behind us
      if (oldX > -60 && walks(ACTS[oldN % 6])) { oldX -= 24 * dt; oldPhase += 24 * dt / 60; deep = Math.min(1, deep + dt * 2.5) }
      }
      const same = npc.g === L.me
      const k = step === 'meet' ? smooth(t / 0.9) : 0
      const hug = same ? k : 0, bow = same ? 0 : k
      // man and woman keep a respectful distance; two of the same kind step close
      const me: Pose = {
        ...still(HERO_X + hug * 19 - bow * 12, 1, HERO[L.me]), phase, walk, hug, bow,
        wave: step === 'ask' ? smooth(t * 3) * (1 - smooth((t - 1.3) * 3)) : step === 'idle' ? 0.6 : 0,
        nod: step === 'bye' ? Math.sin(t * 6) : 0,
        talk: (step === 'ask' && t < 1.2) || step === 'bye' || (step === 'meet' && (same ? t > 1 : t > 0.5 && t < 1.8)),
      }
      const them: Pose = {
        ...still(npcX - hug * 19 + bow * 12, -1, npc), hug, bow,
        shake: step === 'no' ? Math.sin(t * 9) * (1 - smooth(t - 0.6)) : 0,
        nod: step === 'yes' ? Math.sin(t * 8) : 0,
        talk: ((step === 'no' || step === 'yes') && t < 1) || (step === 'meet' && !same && t > 1.9),
        act: ACTS[n % 6], busy, sit: sitting, phase: npcPhase, walk: npcWalk,
      }
      if (step === 'idle') me.x = W / 2

      street(g, art, far, clock)
      passers(g, far, clock)
      const near = step === 'idle' ? [me] : [them, me]
      for (const p of near) groundShadow(g, p.x)
      if (oldX > -60 && step !== 'idle') groundShadow(g, oldX, 0.95)
      // people of slightly different heights
      const sized = (p: Pose, k: number, back = 0) => {
        g.save(); g.translate(p.x, GROUND - back * 10); g.scale(k, k); g.translate(-p.x, -GROUND)
        draw([p])
        g.restore()
      }
      if (step !== 'idle') {
        const oldAct = ACTS[oldN % 6]
        if (oldX > -60) {
          if (oldAct === 'sit') bench(g, oldX, -1)
          const moving = walks(oldAct)
          sized({ ...still(oldX, -1, old), act: oldAct, busy: 1, sit: oldAct === 'sit' ? 1 : 0, phase: oldPhase, walk: moving ? 1 : 0 }, TALL[oldN % 6] * (1 - deep * 0.08), deep)
        }
        if (ACTS[n % 6] === 'sit') bench(g, npcX, -1)
        sized(them, TALL[n % 6])
      }
      draw([me])
      g.drawImage(art.grade, 0, 0, W, H)

      const pop = smooth(t * 5)
      if (step === 'ask') bubble(g, HERO_X, ASK[n % ASK.length], true, pop)
      if (step === 'no') bubble(g, npcX, NO[n % NO.length], false, pop)
      if (step === 'bye') bubble(g, HERO_X, BYE[n % BYE.length], true, pop)
      if (step === 'yes') bubble(g, npcX, YES[n % YES.length], false, pop)
      if (step === 'meet') {
        if (same) {
          if (t > 0.9) {
            bubble(g, (me.x + them.x) / 2, GLAD[n % GLAD.length], true, smooth((t - 0.9) * 5))
            for (let i = 0; i < 7; i++) {
              const f = (t * 0.5 + i / 7) % 1
              g.globalAlpha = 1 - f; g.fillStyle = i % 2 ? '#3f7be0' : '#ef5b7b'
              g.font = `${11 + (i % 3) * 4}px sans-serif`; g.textAlign = 'center'
              g.fillText('\u2665', (me.x + them.x) / 2 + Math.sin(i * 2.4 + f * 4) * 52, 200 - f * 100)
            }
            g.globalAlpha = 1
          }
        } else if (t > 0.4 && t < 1.9) bubble(g, me.x, 'আসসালামু আলাইকুম', true, smooth((t - 0.4) * 5))
        else if (t >= 1.9) bubble(g, them.x, 'ওয়ালাইকুমুস সালাম', false, smooth((t - 1.9) * 5))
      }
      // at most 30 pictures a second (12 when nothing is happening); a slow phone gets longer rests
      nextDraw = now + (calm ? 80 : 30)
      drawnAt = began
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointerdown', hold, { capture: true })
      window.removeEventListener('pointerup', hold, { capture: true })
    }
  }, [])

  // People who turned motion off should not wait for the walking to finish
  useEffect(() => {
    if (!props.found || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setTimeout(() => live.current.onMet(), 600)
    return () => window.clearTimeout(t)
  }, [props.found])

  return <canvas ref={ref} role="img" aria-label="A person walking down a street, asking people to talk" className="mx-auto block w-full max-w-sm overflow-hidden rounded-3xl shadow-soft" />
}
