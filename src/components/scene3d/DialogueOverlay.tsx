import { type MutableRefObject, useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { BubbleTarget, SimSnapshot } from './types'

// Bridge inside Canvas: projects 3D character head world positions to 2D DOM coordinates
export function DialogueProjector({
  simRef,
  bubbleElRef,
  heartsElRef,
  onBubbleMeta,
  onHeartsToggle,
}: {
  simRef: MutableRefObject<SimSnapshot>
  bubbleElRef: MutableRefObject<HTMLDivElement | null>
  heartsElRef: MutableRefObject<HTMLDivElement | null>
  onBubbleMeta: (b: Pick<BubbleTarget, 'id' | 'text' | 'mine'> | null) => void
  onHeartsToggle: (active: boolean) => void
}) {
  const { camera, size } = useThree()
  const vec = useRef(new THREE.Vector3())
  const lastId = useRef<string | null>(null)
  const lastHearts = useRef(false)

  useFrame(() => {
    const sim = simRef.current
    const b = sim.bubble
    const nextId = b ? b.id : null
    if (nextId !== lastId.current) {
      lastId.current = nextId
      onBubbleMeta(b ? { id: b.id, text: b.text, mine: b.mine } : null)
    }

    if (b && bubbleElRef.current) {
      vec.current.set(b.worldX, b.worldY, b.worldZ).project(camera)
      const px = Math.max(82, Math.min(size.width - 82, (vec.current.x * 0.5 + 0.5) * size.width))
      const py = Math.max(36, Math.min(size.height - 40, (-vec.current.y * 0.5 + 0.5) * size.height))
      bubbleElRef.current.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -100%) scale(${b.scale})`
    }

    if (sim.heartsActive !== lastHearts.current) {
      lastHearts.current = sim.heartsActive
      onHeartsToggle(sim.heartsActive)
    }
    if (sim.heartsActive && heartsElRef.current) {
      const midX = (sim.heroX + sim.npcX) / 2
      vec.current.set(midX, 1.35, -0.65).project(camera)
      const px = (vec.current.x * 0.5 + 0.5) * size.width
      const py = (-vec.current.y * 0.5 + 0.5) * size.height
      heartsElRef.current.style.transform = `translate3d(${px}px, ${py}px, 0)`
    }
  })

  return null
}

// Crisp Bengali HTML/CSS dialogue bubbles + floating hearts outside WebGL
export function DialogueDomLayer({
  bubble,
  hearts,
  bubbleElRef,
  heartsElRef,
}: {
  bubble: Pick<BubbleTarget, 'id' | 'text' | 'mine'> | null
  hearts: boolean
  bubbleElRef: MutableRefObject<HTMLDivElement | null>
  heartsElRef: MutableRefObject<HTMLDivElement | null>
}) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!hearts) return
    const id = window.setInterval(() => setTick((v) => v + 1), 80)
    return () => window.clearInterval(id)
  }, [hearts])

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {bubble && (
        <div
          ref={(el) => {
            bubbleElRef.current = el
          }}
          style={{ willChange: 'transform', fontFamily: 'Inter, "Noto Sans Bengali", sans-serif' }}
          className={`absolute left-0 top-0 max-w-[178px] px-3 py-1.5 text-center text-xs font-semibold leading-snug shadow-lg ${
            bubble.mine
              ? 'rounded-[14px_14px_14px_3px] bg-[#2f6bdc] text-white'
              : 'rounded-[14px_14px_3px_14px] bg-white text-[#17264a]'
          }`}
        >
          {bubble.text}
        </div>
      )}

      {hearts && (
        <div
          ref={(el) => {
            heartsElRef.current = el
          }}
          className="absolute left-0 top-0"
        >
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const f = ((tick * 0.04 + i / 6) % 1)
            const dx = Math.sin(i * 2.3 + f * 4) * 38
            const dy = -f * 76
            return (
              <span
                key={i}
                style={{
                  transform: `translate3d(${dx}px, ${dy}px, 0)`,
                  opacity: 1 - f,
                  color: i % 2 ? '#3f7be0' : '#ef5b7b',
                  fontSize: `${12 + (i % 3) * 4}px`,
                }}
                className="absolute left-0 top-0 select-none"
              >
                {'\u2665'}
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}