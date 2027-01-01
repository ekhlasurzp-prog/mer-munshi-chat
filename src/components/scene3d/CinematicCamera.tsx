import '@react-three/fiber'
import { type MutableRefObject, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { SimSnapshot } from './types'

// 3/4 street-level cinematic framing so character faces, expressions & outfits are clearly visible
export default function CinematicCamera({ simRef }: { simRef: MutableRefObject<SimSnapshot> }) {
  const { camera } = useThree()
  const lookAtTarget = useRef(new THREE.Vector3(0.08, 1.18, -0.65))
  const desiredPos = useRef(new THREE.Vector3(0.68, 1.38, 3.35))
  const desiredLook = useRef(new THREE.Vector3(0.08, 1.18, -0.65))

  useFrame((_, delta) => {
    const sim = simRef.current
    const k = Math.min(1, delta * 3.0)

    if (sim.step === 'idle') {
      desiredPos.current.set(0.65, 1.36, 3.25)
      desiredLook.current.set(0.06, 1.18, -0.65)
    } else if (sim.step === 'walk') {
      desiredPos.current.set(0.95, 1.42, 4.15)
      desiredLook.current.set(0.25, 1.16, -0.65)
    } else {
      const midX = (sim.heroX + sim.npcX) / 2
      const zoom = sim.step === 'meet' ? 3.25 : 3.65
      desiredPos.current.set(midX + 0.55, 1.38, zoom)
      desiredLook.current.set(midX, 1.18, -0.65)
    }

    desiredPos.current.y += Math.sin(sim.clock * 1.15) * 0.011
    desiredPos.current.x += Math.cos(sim.clock * 0.72) * 0.012

    camera.position.lerp(desiredPos.current, k)
    lookAtTarget.current.lerp(desiredLook.current, k)
    camera.lookAt(lookAtTarget.current)
  })

  return null
}