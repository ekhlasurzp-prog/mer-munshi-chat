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

function toTexture(c: HTMLCanvasElement, repeatX: number, repeatY: number, isColor: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.anisotropy = 4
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
  const [c, g] = makeCanvas(256, 256)
  g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`
  g.fillRect(0, 0, 256, 256)
  // Subtle natural subsurface warmth & pores (#28, #38)
  for (let i = 0; i < 4000; i++) {
    const x = r() * 256
    const y = r() * 256
    const d = Math.floor((r() - 0.5) * 14)
    const warm = r() < 0.35 ? 6 : 0
    g.fillStyle = `rgba(${Math.min(255, base[0] + d + warm)},${Math.max(0, base[1] + d)},${Math.max(0, base[2] + d - 2)},0.25)`
    g.fillRect(x, y, 2, 2)
  }
  return toTexture(c, 1, 1, true)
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

  // 1. Asphalt with aggregate stone, tyre tracks & subtle wet puddles (#45, #47)
  const [ac, ag] = makeCanvas(512, 512)
  const [arc, arg] = makeCanvas(512, 512)
  const [abc, abg] = makeCanvas(512, 512)
  ag.fillStyle = '#383b42'
  ag.fillRect(0, 0, 512, 512)
  arg.fillStyle = '#d2d2d2'
  arg.fillRect(0, 0, 512, 512)
  abg.fillStyle = '#808080'
  abg.fillRect(0, 0, 512, 512)

  for (let i = 0; i < 15000; i++) {
    const x = r() * 512
    const y = r() * 512
    const sz = 0.7 + r() * 1.8
    const shade = Math.floor(38 + r() * 44)
    ag.fillStyle = `rgb(${shade},${shade + 1},${shade + 4})`
    ag.fillRect(x, y, sz, sz)
    const bVal = Math.floor(105 + r() * 50)
    abg.fillStyle = `rgb(${bVal},${bVal},${bVal})`
    abg.fillRect(x, y, sz, sz)
  }
  for (const ty of [150, 340]) {
    const grad = ag.createLinearGradient(0, ty - 28, 0, ty + 28)
    grad.addColorStop(0, 'rgba(18,20,24,0)')
    grad.addColorStop(0.5, 'rgba(18,20,24,0.24)')
    grad.addColorStop(1, 'rgba(18,20,24,0)')
    ag.fillStyle = grad
    ag.fillRect(0, ty - 28, 512, 56)

    const rGrad = arg.createLinearGradient(0, ty - 28, 0, ty + 28)
    rGrad.addColorStop(0, 'rgba(120,120,120,0)')
    rGrad.addColorStop(0.5, 'rgba(120,120,120,0.45)')
    rGrad.addColorStop(1, 'rgba(120,120,120,0)')
    arg.fillStyle = rGrad
    arg.fillRect(0, ty - 28, 512, 56)
  }
  // Glossy wet puddles along the street (#47)
  for (const [px, py, prx, pry] of [
    [130, 80, 62, 22],
    [370, 95, 74, 24],
    [250, 415, 58, 20],
  ]) {
    const pg = ag.createRadialGradient(px, py, 6, px, py, prx)
    pg.addColorStop(0, 'rgba(18,22,28,0.48)')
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

    const rg = arg.createRadialGradient(px, py, 6, px, py, prx)
    rg.addColorStop(0, 'rgba(22,22,22,0.92)') // smooth mirror-like wet puddle
    rg.addColorStop(1, 'rgba(22,22,22,0)')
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
  for (let c = 0; c < 4; c++) {
    let cx = r() * 512
    let cy = r() * 512
    ag.strokeStyle = 'rgba(14,15,18,0.58)'
    ag.lineWidth = 1.2
    abg.strokeStyle = 'rgb(36,36,36)'
    abg.lineWidth = 1.5
    ag.beginPath()
    abg.beginPath()
    ag.moveTo(cx, cy)
    abg.moveTo(cx, cy)
    for (let s = 0; s < 10; s++) {
      cx += (r() - 0.3) * 28
      cy += (r() - 0.5) * 22
      ag.lineTo(cx, cy)
      abg.lineTo(cx, cy)
    }
    ag.stroke()
    abg.stroke()
  }

  // 2. Sidewalk concrete paver tiles
  const [sc, sg] = makeCanvas(512, 512)
  const [sbc, sbg] = makeCanvas(512, 512)
  sg.fillStyle = '#b9b2a6'
  sg.fillRect(0, 0, 512, 512)
  sbg.fillStyle = '#909090'
  sbg.fillRect(0, 0, 512, 512)
  const tile = 128
  for (let gx = 0; gx < 512; gx += tile) {
    for (let gy = 0; gy < 512; gy += tile) {
      const tone = 172 + Math.floor((r() - 0.5) * 22)
      sg.fillStyle = `rgb(${tone + 4},${tone},${tone - 8})`
      sg.fillRect(gx + 2, gy + 2, tile - 4, tile - 4)
      sg.strokeStyle = '#7e776c'
      sg.lineWidth = 3
      sg.strokeRect(gx + 1.5, gy + 1.5, tile - 3, tile - 3)
      sbg.strokeStyle = '#383838'
      sbg.lineWidth = 4
      sbg.strokeRect(gx + 1.5, gy + 1.5, tile - 3, tile - 3)
    }
  }
  for (let i = 0; i < 4500; i++) {
    sg.fillStyle = r() < 0.5 ? 'rgba(70,60,48,0.12)' : 'rgba(255,250,240,0.14)'
    sg.fillRect(r() * 512, r() * 512, 1.5, 1.5)
  }

  // 3. Curb
  const [cc, cg] = makeCanvas(256, 64)
  cg.fillStyle = '#c9a64d'
  cg.fillRect(0, 0, 128, 64)
  cg.fillStyle = '#3e4147'
  cg.fillRect(128, 0, 128, 64)
  for (let i = 0; i < 500; i++) {
    cg.fillStyle = r() < 0.5 ? 'rgba(20,20,20,0.14)' : 'rgba(255,255,255,0.08)'
    cg.fillRect(r() * 256, r() * 64, 2, 2)
  }

  // 4. Brick facade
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
      bbg.fillStyle = '#b8b8b8'
      bbg.fillRect(x + 1.5, y + 1.5, 29, 13)
    }
  }

  // 5. Cut stone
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

  // 6. Plaster concrete
  const [pc, pg] = makeCanvas(256, 256)
  pg.fillStyle = '#d8d2c7'
  pg.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 3200; i++) {
    pg.fillStyle = r() < 0.5 ? 'rgba(60,55,48,0.08)' : 'rgba(255,255,255,0.12)'
    pg.fillRect(r() * 256, r() * 256, 2, 2)
  }

  // 7. Bark
  const [bkc, bkg] = makeCanvas(128, 256)
  bkg.fillStyle = '#533b2b'
  bkg.fillRect(0, 0, 128, 256)
  for (let i = 0; i < 160; i++) {
    bkg.fillStyle = r() < 0.6 ? '#3a271b' : '#6c503b'
    bkg.fillRect(r() * 128, r() * 256, 2 + r() * 3, 18 + r() * 40)
  }

  // 8. Leaf cluster
  const [fc, fg] = makeCanvas(256, 256)
  fg.clearRect(0, 0, 256, 256)
  for (let i = 0; i < 240; i++) {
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

  // 9. Cloud sprite
  const [clc, clg] = makeCanvas(256, 128)
  clg.clearRect(0, 0, 256, 128)
  for (let i = 0; i < 26; i++) {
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

  // 10. Suit fabric weave + silver-grey silk tie (Male Photo 1)
  const [sfc, sfg] = makeCanvas(128, 128)
  sfg.fillStyle = '#1b1d24'
  sfg.fillRect(0, 0, 128, 128)
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const v = 26 + (((x + y) % 4 === 0 ? 5 : 0) + Math.floor(r() * 6))
      sfg.fillStyle = `rgb(${v},${v + 2},${v + 7})`
      sfg.fillRect(x, y, 2, 2)
    }
  }

  const [tc, tg] = makeCanvas(128, 128)
  tg.fillStyle = '#9aa1ae'
  tg.fillRect(0, 0, 128, 128)
  for (let y = 0; y < 128; y += 3) {
    for (let x = 0; x < 128; x += 3) {
      const diag = (x + y) % 6 === 0
      tg.fillStyle = diag ? '#bcc3d0' : '#7d8593'
      tg.fillRect(x, y, 2, 2)
    }
  }

  // 11. Forest-green abaya with twin vertical cream embroidered lace strips (Female Photo 2)
  const [abc2, abg2] = makeCanvas(512, 512)
  abg2.fillStyle = '#0f4638'
  abg2.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 6500; i++) {
    abg2.fillStyle = r() < 0.5 ? 'rgba(28,100,82,0.18)' : 'rgba(6,36,28,0.22)'
    abg2.fillRect(r() * 512, r() * 512, 2, 2)
  }
  // Twin vertical cream/beige floral-lace strips on front center of cylinder UV (x ≈ 128 is front in Three.js cylinder/cone!)
  // Wait: In Three.js CylinderGeometry/ConeGeometry, theta=0 starts at +Z (Wait: x = sin(theta), z = cos(theta), so u=0 is +Z, wait: u=0.5 is -Z, u=0 / u=1 is +Z!)
  // Let's draw strips on the front panel at u ≈ 0.0 / 1.0 AND u ≈ 0.5? Better: we will place a dedicated front-panel strip or set cylinder rotation so u=0.5 faces +Z!
  // With cylinder.rotation.y = Math.PI, u=0.5 (x=256) faces straight forward (+Z)!
  for (const sx of [234, 278]) {
    abg2.fillStyle = '#dfd0bc'
    abg2.fillRect(sx - 6, 0, 12, 512)
    abg2.fillStyle = '#b9a38b'
    for (let y = 4; y < 512; y += 12) {
      abg2.fillRect(sx - 4, y, 8, 5)
    }
  }

  // 12. Mauve / dusty-pink hijab weave (Female Photo 2)
  const [hc, hg] = makeCanvas(256, 256)
  hg.fillStyle = '#cfa3ba'
  hg.fillRect(0, 0, 256, 256)
  for (let y = 0; y < 256; y += 2) {
    hg.fillStyle = y % 4 === 0 ? 'rgba(255,240,248,0.08)' : 'rgba(130,85,112,0.09)'
    hg.fillRect(0, y, 256, 1)
  }

  // 13. Soft contact shadow disc (#2, #5)
  const [csc, csg] = makeCanvas(128, 128)
  const cgrad = csg.createRadialGradient(64, 64, 4, 64, 64, 60)
  cgrad.addColorStop(0, 'rgba(15,20,30,0.48)')
  cgrad.addColorStop(0.55, 'rgba(15,20,30,0.22)')
  cgrad.addColorStop(1, 'rgba(15,20,30,0)')
  csg.fillStyle = cgrad
  csg.fillRect(0, 0, 128, 128)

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