import * as THREE from 'three'

// Deterministic pseudo-random generator for crisp repeatable PBR textures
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
  dispose: () => void
}

let cachedSet: UrbanTextureSet | null = null
let refCount = 0

export function acquireUrbanTextures(): UrbanTextureSet {
  refCount += 1
  if (cachedSet) return cachedSet

  const r = mulberry32(4219)

  // 1. Asphalt color + roughness + bump (with aggregate stone chips, tyre wear, subtle cracks)
  const [ac, ag] = makeCanvas(512, 512)
  const [arc, arg] = makeCanvas(512, 512)
  const [abc, abg] = makeCanvas(512, 512)
  ag.fillStyle = '#3c3f45'
  ag.fillRect(0, 0, 512, 512)
  arg.fillStyle = '#d4d4d4' // fairly rough asphalt
  arg.fillRect(0, 0, 512, 512)
  abg.fillStyle = '#808080'
  abg.fillRect(0, 0, 512, 512)

  for (let i = 0; i < 14000; i++) {
    const x = r() * 512
    const y = r() * 512
    const sz = 0.7 + r() * 1.8
    const shade = Math.floor(42 + r() * 44)
    ag.fillStyle = `rgb(${shade},${shade + 1},${shade + 4})`
    ag.fillRect(x, y, sz, sz)
    const bVal = Math.floor(105 + r() * 50)
    abg.fillStyle = `rgb(${bVal},${bVal},${bVal})`
    abg.fillRect(x, y, sz, sz)
  }
  // Subtle longitudinal tyre tracks (smoother roughness)
  for (const ty of [150, 340]) {
    const grad = ag.createLinearGradient(0, ty - 28, 0, ty + 28)
    grad.addColorStop(0, 'rgba(18,20,24,0)')
    grad.addColorStop(0.5, 'rgba(18,20,24,0.22)')
    grad.addColorStop(1, 'rgba(18,20,24,0)')
    ag.fillStyle = grad
    ag.fillRect(0, ty - 28, 512, 56)

    const rGrad = arg.createLinearGradient(0, ty - 28, 0, ty + 28)
    rGrad.addColorStop(0, 'rgba(140,140,140,0)')
    rGrad.addColorStop(0.5, 'rgba(140,140,140,0.45)')
    rGrad.addColorStop(1, 'rgba(140,140,140,0)')
    arg.fillStyle = rGrad
    arg.fillRect(0, ty - 28, 512, 56)
  }
  // Hairline asphalt cracks
  for (let c = 0; c < 4; c++) {
    let cx = r() * 512
    let cy = r() * 512
    ag.strokeStyle = 'rgba(16,17,20,0.55)'
    ag.lineWidth = 1.1
    abg.strokeStyle = 'rgb(40,40,40)'
    abg.lineWidth = 1.4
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
      const tone = 172 + Math.floor((r() - 0.5) * 20)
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
    const x = r() * 512
    const y = r() * 512
    sg.fillStyle = r() < 0.5 ? 'rgba(70,60,48,0.12)' : 'rgba(255,250,240,0.14)'
    sg.fillRect(x, y, 1.5, 1.5)
  }

  // 3. Yellow & dark-charcoal painted urban curb
  const [cc, cg] = makeCanvas(256, 64)
  cg.fillStyle = '#c9a64d'
  cg.fillRect(0, 0, 128, 64)
  cg.fillStyle = '#3e4147'
  cg.fillRect(128, 0, 128, 64)
  for (let i = 0; i < 500; i++) {
    cg.fillStyle = r() < 0.5 ? 'rgba(20,20,20,0.14)' : 'rgba(255,255,255,0.08)'
    cg.fillRect(r() * 256, r() * 64, 2, 2)
  }

  // 4. Brick building facade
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

  // 5. Cut limestone facade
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

  // 6. Plaster concrete texture
  const [pc, pg] = makeCanvas(256, 256)
  pg.fillStyle = '#d8d2c7'
  pg.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 3200; i++) {
    pg.fillStyle = r() < 0.5 ? 'rgba(60,55,48,0.08)' : 'rgba(255,255,255,0.12)'
    pg.fillRect(r() * 256, r() * 256, 2, 2)
  }

  // 7. Tree bark texture
  const [bkc, bkg] = makeCanvas(128, 256)
  bkg.fillStyle = '#533b2b'
  bkg.fillRect(0, 0, 128, 256)
  for (let i = 0; i < 160; i++) {
    const x = r() * 128
    const y = r() * 256
    bkg.fillStyle = r() < 0.6 ? '#3a271b' : '#6c503b'
    bkg.fillRect(x, y, 2 + r() * 3, 18 + r() * 40)
  }

  // 8. Leaf cluster alpha + natural shading texture for realistic canopy cards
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

  // 9. Soft sunlit volumetric-look cloud sprite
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
    dispose: () => {
      refCount -= 1
      if (refCount > 0 || !cachedSet) return
      Object.values(cachedSet).forEach((v) => {
        if (v instanceof THREE.Texture) v.dispose()
      })
      cachedSet = null
    },
  }
  return cachedSet
}