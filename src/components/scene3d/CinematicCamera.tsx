import '@react-three/fiber'
import { type MutableRefObject, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { SimSnapshot } from './types'

// Prompts #87, #88, #89: Natural ~45mm lens at human eye height with organic handheld breathing & smooth lag
export default function CinematicCamera({ simRef }: { simRef: MutableRefObject<SimSnapshot> }) {
  const { camera } = useThree()
  const lookAtTarget = useRef(new THREE.Vector3(0, 1.24, -0.65))
  const desiredPos = useRef(new THREE.Vector3(0, 1.48, 5.4))
  const desiredLook = useRef(new THREE.Vector3(0, 1.24, -0.65))

  useFrame((_, delta) => {
    const sim = simRef.current
    const k = Math.min(1, delta * 3.0)

    if (sim.step === 'idle') {
      desiredPos.current.set(0, 1.44, 5.2)
      desiredLook.current.set(0, 1.22, -0.65)
    } else if (sim.step === 'walk') {
      desiredPos.current.set(0.22, 1.50, 5.95)
      desiredLook.current.set(0.22, 1.22, -0.65)
    } else {
      const midX = (sim.heroX + sim.npcX) / 2
      const zoom = sim.step === 'meet' ? 4.85 : 5.35
      desiredPos.current.set(midX, 1.44, zoom)
      desiredLook.current.set(midX, 1.22, -0.65)
    }

    // Subtle organic handheld camera breathing (#89)
    desiredPos.current.y += Math.sin(sim.clock * 1.15) * 0.012
    desiredPos.current.x += Math.cos(sim.clock * 0.72) * 0.014

    camera.position.lerp(desiredPos.current, k)
    lookAtTarget.current.lerp(desiredLook.current, k)
    camera.lookAt(lookAtTarget.current)
  })

  return null
}