  // Helper to paint a crisp recessed window on facade tile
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