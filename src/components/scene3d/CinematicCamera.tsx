import '@react-three/fiber'
import { type MutableRefObject, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { SimSnapshot } from './types'

// Pedestrian-level 35–50mm lens framing (FOV 40°), keeping main characters 5–10m from camera
export default function CinematicCamera({ simRef }: { simRef: MutableRefObject<SimSnapshot> }) {
  const { camera } = useThree()
  const lookAtTarget = useRef(new THREE.Vector3(0, 1.18, -0.65))
  const desiredPos = useRef(new THREE.Vector3(0, 1.48, 6.2))
  const desiredLook = useRef(new THREE.Vector3(0, 1.18, -0.65))

  useFrame((_, delta) => {
    const sim = simRef.current
    const k = Math.min(1, delta * 3.5)

    // Frame the hero when idle; shift subtly to center both characters during conversation
    if (sim.step === 'idle') {
      desiredPos.current.set(0, 1.46, 5.8)
      desiredLook.current.set(0, 1.18, -0.65)
    } else if (sim.step === 'walk') {
      desiredPos.current.set(0.25, 1.52, 6.4)
      desiredLook.current.set(0.25, 1.18, -0.65)
    } else {
      const midX = (sim.heroX + sim.npcX) / 2
      const zoom = sim.step === 'meet' ? 5.25 : 5.75
      desiredPos.current.set(midX, 1.46, zoom)
      desiredLook.current.set(midX, 1.18, -0.65)
    }

    // Subtle handheld cinematic breathing
    desiredPos.current.y += Math.sin(sim.clock * 1.1) * 0.015

    camera.position.lerp(desiredPos.current, k)
    lookAtTarget.current.lerp(desiredLook.current, k)
    camera.lookAt(lookAtTarget.current)
  })

  return null
}