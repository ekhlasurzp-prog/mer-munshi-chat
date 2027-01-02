import * as THREE from 'three'

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  return [c, g]
}

function fillNoise(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  br: number,
  bg: number,
  bb: number,
  spread: number,
  r: () => number
) {
  const img = g.createImageData(w, h)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const n = ((r() - 0.5) * spread) | 0
    d[i] = Math.max(0, Math.min(255, br + n))
    d[i + 1] = Math.max(0, Math.min(255, bg + n))
    d[i + 2] = Math.max(0, Math.min(255, bb + n))
    d[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
}

function toTexture(c: HTMLCanvasElement, repeatX: number, repeatY: number, isColor: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.anisotropy = 2
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.needsUpdate = true
  return tex
}

export interface UrbanTextureSet {
  asphaltMap: THREE.CanvasTexture
  asphaltRoughness: THREE.CanvasTexture
  asphaltBump: THREE.CanvasTexture
  sidewalkMap: THREE.CanvasTexture
  sidewalkBump: THREE.CanvasTexture
  curbMap: THREE.CanvasTexture
  brickMap: THREE.CanvasTexture
  brickBump: THREE.CanvasTexture
  stoneMap: THREE.CanvasTexture
  plasterMap: THREE.CanvasTexture
  barkMap: THREE.CanvasTexture
  foliageMap: THREE.CanvasTexture
  cloudMap: THREE.CanvasTexture
  skinMaleMap: THREE.CanvasTexture
  skinFemaleMap: THREE.CanvasTexture
  faceMaleMap: THREE.CanvasTexture
  faceFemaleMap: THREE.CanvasTexture
  suitFabricMap: THREE.CanvasTexture
  tieMap: THREE.CanvasTexture
  abayaFrontMap: THREE.CanvasTexture
  hijabMap: THREE.CanvasTexture
  contactShadowMap: THREE.CanvasTexture
  shopSigns: THREE.CanvasTexture[]
  dispose: () => void
}

let cachedSet: UrbanTextureSet | null = null
let refCount = 0

function makeSkinTexture(base: [number, number, number], r: () => number): THREE.CanvasTexture {
  const [c, g] = makeCanvas(128, 128)
  fillNoise(g, 128, 128, base[0], base[1], base[2], 10, r)
  return toTexture(c, 1, 1, true)
}

function makeFaceTexture(isMale: boolean, base: [number, number, number], r: () => number): THREE.CanvasTexture {
  const [c, g] = makeCanvas(256, 256)
  fillNoise(g, 256, 256, base[0], base[1], base[2], 8, r)

  for (const cx of [112, 144]) {
    const ch = g.createRadialGradient(cx, 143, 1, cx, 143, 11)
    ch.addColorStop(0, isMale ? 'rgba(175,92,68,0.22)' : 'rgba(205,112,102,0.24)')
    ch.addColorStop(1, 'rgba(180,100,80,0)')
    g.fillStyle = ch
    g.fillRect(cx - 12, 131, 24, 24)
  }

  for (const ex of [116, 140]) {
    const es = g.createRadialGradient(ex, 125, 1, ex, 125, 9)
    es.addColorStop(0, 'rgba(80,45,32,0.28)')
    es.addColorStop(1, 'rgba(80,45,32,0)')
    g.fillStyle = es
    g.fillRect(ex - 10, 115, 20, 20)
  }

  g.fillStyle = 'rgba(255,232,210,0.16)'
  g.fillRect(126, 124, 4, 21)
  g.fillStyle = 'rgba(70,38,24,0.34)'
  g.beginPath()
  g.ellipse(124.5, 145.5, 2, 1.3, 0, 0, Math.PI * 2)
  g.ellipse(131.5, 145.5, 2, 1.3, 0, 0, Math.PI * 2)
  g.fill()

  g.strokeStyle = '#1b1410'
  g.lineCap = 'round'
  g.lineWidth = isMale ? 2.6 : 1.8
  g.beginPath()
  g.moveTo(108.5, 117)
  g.quadraticCurveTo(116, 113.5, 123, 116)
  g.moveTo(133, 116)
  g.quadraticCurveTo(140, 113.5, 147.5, 117)
  g.stroke()

  g.strokeStyle = '#18110e'
  g.lineWidth = 1.2
  g.beginPath()
  g.moveTo(111, 124)
  g.quadraticCurveTo(116, 121.5, 121, 124.5)
  g.moveTo(135, 124.5)
  g.quadraticCurveTo(140, 121.5, 145, 124)
  g.stroke()

  g.fillStyle = isMale ? '#8c5347' : '#a96b64'
  g.beginPath()
  g.moveTo(120, 159)
  g.quadraticCurveTo(128, 156, 136, 159)
  g.quadraticCurveTo(128, 164.5, 120, 159)
  g.fill()

  if (isMale) {
    g.fillStyle = 'rgba(26,18,14,0.86)'
    g.beginPath()
    g.moveTo(117.5, 156)
    g.quadraticCurveTo(128, 150, 138.5, 156)
    g.quadraticCurveTo(128, 153.5, 117.5, 156)
    g.fill()
    for (let i = 0; i < 220; i++) {
      const a = r() * Math.PI * 2
      const rx = Math.cos(a) * (5 + r() * 12)
      const ry = Math.sin(a) * (4 + r() * 9)
      const px = 128 + rx
      const py = 176 + ry
      if (py > 164) {
        g.fillStyle = `rgba(24,18,14,${0.35 + r() * 0.45})`
        g.fillRect(px, py, 1.2, 1.4)
      }
    }
  }

  const tex = toTexture(c, 1, 1, true)
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  return tex
}

function makeSignTexture(title: string, sub: string, bgHex: string, fgHex: string): THREE.CanvasTexture {
  const [c, g] = makeCanvas(512, 128)
  g.fillStyle = bgHex
  g.fillRect(0, 0, 512, 128)
  g.strokeStyle = fgHex
  g.lineWidth = 4
  g.strokeRect(8, 8, 496, 112)
  g.fillStyle = fgHex
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = 'bold 42px "Noto Sans Bengali", Inter, sans-serif'
  g.fillText(title, 256, 50)
  g.font = '22px "Noto Sans Bengali", Inter, sans-serif'
  g.globalAlpha = 0.85
  g.fillText(sub, 256, 94)
  const tex = toTexture(c, 1, 1, true)
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  return tex
}

export function acquireUrbanTextures(): UrbanTextureSet {
  refCount += 1
  if (cachedSet) return cachedSet

  const r = mulberry32(4219)

  const paintWindow = (ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = '#ece5d8'
    ctx.fillRect(62, 46, 132, 164)
    ctx.fillStyle = '#4876a8'
    ctx.fillRect(72, 56, 112, 140)
    ctx.fillStyle = '#6b97c7'
    ctx.fillRect(76, 60, 48, 64)
    ctx.fillStyle = '#cfc7b6'
    ctx.fillRect(54, 204, 148, 14)
  }

  // 1. Asphalt
  const [ac, ag] = makeCanvas(256, 256)
  const [arc, arg] = makeCanvas(256, 256)
  const [abc, abg] = makeCanvas(256, 256)
  fillNoise(ag, 256, 256, 60, 62, 66, 36, r)
  fillNoise(arg, 256, 256, 210, 210, 210, 20, r)
  fillNoise(abg, 256, 256, 128, 128, 128, 45, r)

  for (const ty of [75, 170]) {
    const grad = ag.createLinearGradient(0, ty - 14, 0, ty + 14)
    grad.addColorStop(0, 'rgba(18,20,24,0)')
    grad.addColorStop(0.5, 'rgba(18,20,24,0.25)')
    grad.addColorStop(1, 'rgba(18,20,24,0)')
    ag.fillStyle = grad
    ag.fillRect(0, ty - 14, 256, 28)
  }
  for (const [px, py, prx, pry] of [
    [65, 40, 31, 11],
    [185, 48, 37, 12],
    [125, 208, 29, 10],
  ]) {
    const pg = ag.createRadialGradient(px, py, 3, px, py, prx)
    pg.addColorStop(0, 'rgba(18,22,28,0.45)')
    pg.addColorStop(1, 'rgba(18,22,28,0)')
    ag.save()
    ag.translate(px, py)
    ag.scale(1, pry / prx)
    ag.translate(-px, -py)
    ag.fillStyle = pg
    ag.beginPath()
    ag.arc(px, py, prx, 0, Math.PI * 2)
    ag.fill()
    ag.restore()

    const rg = arg.createRadialGradient(px, py, 3, px, py, prx)
    rg.addColorStop(0, 'rgba(30,30,30,0.88)')
    rg.addColorStop(1, 'rgba(30,30,30,0)')
    arg.save()
    arg.translate(px, py)
    arg.scale(1, pry / prx)
    arg.translate(-px, -py)
    arg.fillStyle = rg
    arg.beginPath()
    arg.arc(px, py, prx, 0, Math.PI * 2)
    arg.fill()
    arg.restore()
  }

  // 2. Sidewalk
  const [sc, sg] = makeCanvas(256, 256)
  const [sbc, sbg] = makeCanvas(256, 256)
  fillNoise(sg, 256, 256, 182, 176, 166, 14, r)
  sbg.fillStyle = '#909090'
  sbg.fillRect(0, 0, 256, 256)
  const tile = 64
  for (let gx = 0; gx < 256; gx += tile) {
    for (let gy = 0; gy < 256; gy += tile) {
      sg.strokeStyle = '#7e776c'
      sg.lineWidth = 2
      sg.strokeRect(gx + 1, gy + 1, tile - 2, tile - 2)
      sbg.strokeStyle = '#383838'
      sbg.lineWidth = 3
      sbg.strokeRect(gx + 1, gy + 1, tile - 2, tile - 2)
    }
  }

  // 3. Curb
  const [cc, cg] = makeCanvas(128, 32)
  cg.fillStyle = '#c9a64d'
  cg.fillRect(0, 0, 64, 32)
  cg.fillStyle = '#3e4147'
  cg.fillRect(64, 0, 64, 32)

  // 4. Brick with window
  const [bc, bg] = makeCanvas(256, 256)
  const [bbc, bbg] = makeCanvas(256, 256)
  bg.fillStyle = '#8d8479'
  bg.fillRect(0, 0, 256, 256)
  bbg.fillStyle = '#585858'
  bbg.fillRect(0, 0, 256, 256)
  for (let row = 0; row < 16; row++) {
    const y = row * 16
    const offset = (row % 2) * 16
    for (let col = -1; col < 9; col++) {
      const x = col * 32 + offset
      const rr = 148 + Math.floor((r() - 0.5) * 34)
      const gg = 72 + Math.floor((r() - 0.5) * 20)
      const bb = 52 + Math.floor((r() - 0.5) * 16)
      bg.fillStyle = `rgb(${rr},${gg},${bb})`
      bg.fillRect(x + 1.5, y + 1.5, 29, 13)
    }
  }
  paintWindow(bg)

  // 5. Cut stone with window
  const [stc, stg] = makeCanvas(256, 256)
  stg.fillStyle = '#9a9080'
  stg.fillRect(0, 0, 256, 256)
  for (let row = 0; row < 8; row++) {
    const y = row * 32
    const off = (row % 2) * 32
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + off
      const v = 186 + Math.floor((r() - 0.5) * 22)
      stg.fillStyle = `rgb(${v},${v - 7},${v - 19})`
      stg.fillRect(x + 2, y + 2, 60, 28)
    }
  }
  paintWindow(stg)

  // 6. Plaster with window
  const [pc, pg] = makeCanvas(256, 256)
  fillNoise(pg, 256, 256, 216, 210, 199, 12, r)
  paintWindow(pg)

  // 7. Bark
  const [bkc, bkg] = makeCanvas(128, 256)
  bkg.fillStyle = '#533b2b'
  bkg.fillRect(0, 0, 128, 256)
  for (let i = 0; i < 120; i++) {
    bkg.fillStyle = r() < 0.6 ? '#3a271b' : '#6c503b'
    bkg.fillRect(r() * 128, r() * 256, 2 + r() * 3, 18 + r() * 40)
  }

  // 8. Leaf cluster
  const [fc, fg] = makeCanvas(256, 256)
  fg.clearRect(0, 0, 256, 256)
  for (let i = 0; i < 200; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * 98
    const lx = 128 + Math.cos(a) * d
    const ly = 128 + Math.sin(a) * d
    const sun = (lx - 40) / 200 - (ly - 40) / 220
    const gCol = Math.max(68, Math.min(168, Math.floor(96 + sun * 55 + (r() - 0.5) * 28)))
    const rCol = Math.max(28, Math.floor(gCol * 0.48))
    const bCol = Math.max(24, Math.floor(gCol * 0.34))
    fg.save()
    fg.translate(lx, ly)
    fg.rotate(r() * Math.PI)
    fg.fillStyle = `rgb(${rCol},${gCol},${bCol})`
    fg.beginPath()
    fg.ellipse(0, 0, 12 + r() * 8, 6 + r() * 4, 0, 0, Math.PI * 2)
    fg.fill()
    fg.restore()
  }

  // 9. Cloud
  const [clc, clg] = makeCanvas(256, 128)
  clg.clearRect(0, 0, 256, 128)
  for (let i = 0; i < 22; i++) {
    const cx = 68 + r() * 120
    const cy = 44 + r() * 42
    const rad = 24 + r() * 28
    const gr = clg.createRadialGradient(cx, cy - rad * 0.25, rad * 0.1, cx, cy, rad)
    const bright = cy < 64 ? 255 : 232
    gr.addColorStop(0, `rgba(${bright},${bright + (bright === 255 ? 0 : 4)},${bright === 255 ? 250 : 244},0.52)`)
    gr.addColorStop(1, 'rgba(235,242,252,0)')
    clg.fillStyle = gr
    clg.beginPath()
    clg.arc(cx, cy, rad, 0, Math.PI * 2)
    clg.fill()
  }

  // 10. Suit & Tie
  const [sfc, sfg] = makeCanvas(64, 64)
  fillNoise(sfg, 64, 64, 28, 30, 38, 10, r)

  const [tc, tg] = makeCanvas(64, 64)
  tg.fillStyle = '#9aa1ae'
  tg.fillRect(0, 0, 64, 64)
  for (let y = 0; y < 64; y += 3) {
    for (let x = 0; x < 64; x += 3) {
      tg.fillStyle = (x + y) % 6 === 0 ? '#c7cdd9' : '#7b8391'
      tg.fillRect(x, y, 2, 2)
    }
  }

  // 11. Abaya
  const [abc2, abg2] = makeCanvas(256, 256)
  abg2.fillStyle = '#0f4638'
  abg2.fillRect(0, 0, 256, 256)
  for (let x = 0; x < 256; x += 16) {
    const fold = abg2.createLinearGradient(x, 0, x + 16, 0)
    fold.addColorStop(0, 'rgba(6,28,22,0.22)')
    fold.addColorStop(0.5, 'rgba(26,95,77,0.16)')
    fold.addColorStop(1, 'rgba(6,28,22,0.22)')
    abg2.fillStyle = fold
    abg2.fillRect(x, 0, 16, 256)
  }
  for (const sx of [117, 139]) {
    abg2.fillStyle = '#e5d6c1'
    abg2.fillRect(sx - 3, 0, 6, 256)
    abg2.fillStyle = '#b99f84'
    for (let y = 2; y < 256; y += 6) {
      abg2.fillRect(sx - 2, y, 4, 2.5)
    }
  }

  // 12. Hijab
  const [hc, hg] = makeCanvas(128, 128)
  fillNoise(hg, 128, 128, 207, 163, 186, 10, r)

  // 13. Contact shadow
  const [csc, csg] = makeCanvas(64, 64)
  const cgrad = csg.createRadialGradient(32, 32, 2, 32, 32, 30)
  cgrad.addColorStop(0, 'rgba(15,20,30,0.48)')
  cgrad.addColorStop(0.55, 'rgba(15,20,30,0.22)')
  cgrad.addColorStop(1, 'rgba(15,20,30,0)')
  csg.fillStyle = cgrad
  csg.fillRect(0, 0, 64, 64)

  const asphaltMap = toTexture(ac, 14, 2, true)
  const asphaltRoughness = toTexture(arc, 14, 2, false)
  const asphaltBump = toTexture(abc, 14, 2, false)
  const sidewalkMap = toTexture(sc, 24, 2, true)
  const sidewalkBump = toTexture(sbc, 24, 2, false)
  const curbMap = toTexture(cc, 28, 1, true)
  const brickMap = toTexture(bc, 2, 3, true)
  const brickBump = toTexture(bbc, 2, 3, false)
  const stoneMap = toTexture(stc, 2, 3, true)
  const plasterMap = toTexture(pc, 2, 3, true)
  const barkMap = toTexture(bkc, 1, 2, true)
  const foliageMap = toTexture(fc, 1, 1, true)
  foliageMap.wrapS = THREE.ClampToEdgeWrapping
  foliageMap.wrapT = THREE.ClampToEdgeWrapping
  const cloudMap = toTexture(clc, 1, 1, true)
  cloudMap.wrapS = THREE.ClampToEdgeWrapping
  cloudMap.wrapT = THREE.ClampToEdgeWrapping

  const skinMaleMap = makeSkinTexture([184, 124, 86], r)
  const skinFemaleMap = makeSkinTexture([208, 160, 128], r)
  const faceMaleMap = makeFaceTexture(true, [184, 124, 86], r)
  const faceFemaleMap = makeFaceTexture(false, [208, 160, 128], r)
  const suitFabricMap = toTexture(sfc, 2, 2, true)
  const tieMap = toTexture(tc, 2, 4, true)
  const abayaFrontMap = toTexture(abc2, 1, 1, true)
  const hijabMap = toTexture(hc, 2, 2, true)
  const contactShadowMap = toTexture(csc, 1, 1, true)
  contactShadowMap.wrapS = THREE.ClampToEdgeWrapping
  contactShadowMap.wrapT = THREE.ClampToEdgeWrapping

  const shopSigns = [
    makeSignTexture('বই ও স্টেশনারি', 'বই, খাতা ও কলম পাওয়া যায়', '#1e4273', '#f7f2dc'),
    makeSignTexture('চা-নাশতা কর্নার', 'তাজা চা ও বিস্কুট', '#7a2c24', '#fff5e0'),
    makeSignTexture('ঢাকা ফ্যাশন হাউজ', 'পোশাক ও প্রসাধনী', '#1b5748', '#f5efe2'),
    makeSignTexture('জনতা মেডিকেল হল', 'ওষুধ ও স্বাস্থ্যসেবা', '#2b4f8c', '#ffffff'),
  ]

  cachedSet = {
    asphaltMap,
    asphaltRoughness,
    asphaltBump,
    sidewalkMap,
    sidewalkBump,
    curbMap,
    brickMap,
    brickBump,
    stoneMap,
    plasterMap,
    barkMap,
    foliageMap,
    cloudMap,
    skinMaleMap,
    skinFemaleMap,
    faceMaleMap,
    faceFemaleMap,
    suitFabricMap,
    tieMap,
    abayaFrontMap,
    hijabMap,
    contactShadowMap,
    shopSigns,
    dispose: () => {
      refCount -= 1
      if (refCount > 0 || !cachedSet) return
      Object.values(cachedSet).forEach((v) => {
        if (v instanceof THREE.Texture) v.dispose()
        else if (Array.isArray(v)) v.forEach((t) => t instanceof THREE.Texture && t.dispose())
      })
      cachedSet = null
    },
  }
  return cachedSet
}