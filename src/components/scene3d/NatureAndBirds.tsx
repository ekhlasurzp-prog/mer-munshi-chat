import '@react-three/fiber'
import { type MutableRefObject, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { UrbanTextureSet } from './proceduralTextures'
import type { SimSnapshot } from './types'

const BLOCK_SPAN = 48

interface TreeSpec {
  x: number
  z: number
  scale: number
  seed: number
}

const TREES: TreeSpec[] = [
  { x: -16, z: 0.25, scale: 1.0, seed: 1 },
  { x: -1.5, z: -2.85, scale: 0.92, seed: 2 },
  { x: 14, z: 0.25, scale: 1.08, seed: 3 },
]

function TreeWithBird({
  spec,
  textures,
  simRef,
}: {
  spec: TreeSpec
  textures: UrbanTextureSet
  simRef: MutableRefObject<SimSnapshot>
}) {
  const canopyRef = useRef<THREE.Group>(null)
  const birdHeadRef = useRef<THREE.Group>(null)
  const birdWingRef = useRef<THREE.Mesh>(null)

  const foliageCards = useMemo(
    () => [
      { pos: [0, 4.1, 0] as [number, number, number], rot: [0.1, 0.2, 0] as [number, number, number], s: 2.3 },
      { pos: [-0.85, 3.6, 0.45] as [number, number, number], rot: [-0.2, 0.9, 0.1] as [number, number, number], s: 1.85 },
      { pos: [0.85, 3.7, -0.35] as [number, number, number], rot: [0.25, -0.7, -0.1] as [number, number, number], s: 1.9 },
      { pos: [0.15, 4.45, 0.65] as [number, number, number], rot: [-0.35, 0.15, 0.2] as [number, number, number], s: 1.75 },
      { pos: [-0.3, 3.35, -0.7] as [number, number, number], rot: [0.15, 1.4, -0.15] as [number, number, number], s: 1.8 },
    ],
    []
  )

  useFrame(() => {
    const t = simRef.current.clock
    const wind = 0.7 + 0.5 * Math.sin(t * 0.42 + spec.seed * 2)
    if (canopyRef.current) {
      canopyRef.current.rotation.z = Math.sin(t * 1.4 + spec.seed) * 0.032 * wind
      canopyRef.current.rotation.x = Math.cos(t * 1.1 + spec.seed) * 0.018 * wind
    }
    const beat = (t + spec.seed * 3.7) % 6.3
    if (birdHeadRef.current) {
      birdHeadRef.current.rotation.y = Math.sin(t * 1.1 + spec.seed) > 0.3 ? -0.55 : 0.45
    }
    if (birdWingRef.current) {
      const flick = beat < 0.45 ? Math.abs(Math.sin(beat * 21)) : 0
      birdWingRef.current.rotation.z = flick * 0.65
    }
  })

  return (
    <group position={[spec.x, 0, spec.z]} scale={spec.scale}>
      {/* Main trunk */}
      <mesh position={[0, 1.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.11, 0.19, 3.0, 10]} />
        <meshStandardMaterial map={textures.barkMap} roughness={0.92} />
      </mesh>
      {/* Primary branches */}
      <mesh position={[-0.36, 2.75, 0.1]} rotation={[0, 0, 0.55]} castShadow>
        <cylinderGeometry args={[0.045, 0.08, 1.1, 7]} />
        <meshStandardMaterial map={textures.barkMap} roughness={0.92} />
      </mesh>
      <mesh position={[0.42, 2.85, -0.05]} rotation={[0, 0, -0.48]} castShadow>
        <cylinderGeometry args={[0.045, 0.08, 1.2, 7]} />
        <meshStandardMaterial map={textures.barkMap} roughness={0.92} />
      </mesh>
      {/* Perch twig with resting bird */}
      <mesh position={[0.58, 2.32, 0.08]} rotation={[0, 0, -1.22]} castShadow>
        <cylinderGeometry args={[0.018, 0.028, 0.72, 6]} />
        <meshStandardMaterial map={textures.barkMap} roughness={0.9} />
      </mesh>
      <group position={[0.72, 2.43, 0.08]}>
        <mesh rotation={[0, 0, -0.15]} castShadow>
          <sphereGeometry args={[0.055, 8, 8]} />
          <meshStandardMaterial color="#73553c" roughness={0.8} />
        </mesh>
        <mesh ref={birdWingRef} position={[-0.01, 0.015, 0.04]}>
          <boxGeometry args={[0.075, 0.032, 0.015]} />
          <meshStandardMaterial color="#4b3626" roughness={0.8} />
        </mesh>
        <group ref={birdHeadRef} position={[0.045, 0.045, 0]}>
          <mesh>
            <sphereGeometry args={[0.032, 8, 8]} />
            <meshStandardMaterial color="#583f2c" roughness={0.8} />
          </mesh>
          <mesh position={[0.032, -0.005, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[0.01, 0.03, 5]} />
            <meshStandardMaterial color="#c99a3f" roughness={0.6} />
          </mesh>
        </group>
      </group>

      {/* Wind-animated foliage clusters */}
      <group ref={canopyRef}>
        {foliageCards.map((c, idx) => (
          <group key={idx} position={c.pos} rotation={c.rot}>
            <mesh castShadow>
              <planeGeometry args={[c.s, c.s]} />
              <meshStandardMaterial
                map={textures.foliageMap}
                alphaTest={0.35}
                side={THREE.DoubleSide}
                roughness={0.88}
              />
            </mesh>
            <mesh rotation={[0, Math.PI / 2, 0]} castShadow>
              <planeGeometry args={[c.s, c.s]} />
              <meshStandardMaterial
                map={textures.foliageMap}
                alphaTest={0.35}
                side={THREE.DoubleSide}
                roughness={0.88}
              />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}

interface FlyerSpec {
  startX: number
  y: number
  z: number
  speed: number
  scale: number
  beat: number
  glidePhase: number
}

const FLYERS: FlyerSpec[] = [
  { startX: -18, y: 12.5, z: -26, speed: 3.1, scale: 1.0, beat: 8.5, glidePhase: 0.4 },
  { startX: 6, y: 15.2, z: -38, speed: 2.4, scale: 0.85, beat: 9.6, glidePhase: 1.8 },
  { startX: 22, y: 18.0, z: -52, speed: -2.7, scale: 0.9, beat: 8.9, glidePhase: 2.9 },
  { startX: -8, y: 13.8, z: -31, speed: -2.1, scale: 0.78, beat: 10.2, glidePhase: 4.1 },
]

function FlyingBird({ spec, simRef }: { spec: FlyerSpec; simRef: MutableRefObject<SimSnapshot> }) {
  const rootRef = useRef<THREE.Group>(null)
  const leftWing = useRef<THREE.Group>(null)
  const rightWing = useRef<THREE.Group>(null)

  useFrame(() => {
    const t = simRef.current.clock
    const span = 68
    const raw = spec.startX + t * spec.speed + Math.sin(t * 0.45 + spec.glidePhase) * 2.2
    const x = ((((raw + span / 2) % span) + span) % span) - span / 2
    const y = spec.y + Math.sin(t * 0.65 + spec.glidePhase) * 1.1

    if (rootRef.current) {
      rootRef.current.position.set(x, y, spec.z)
      rootRef.current.rotation.y = spec.speed >= 0 ? 0 : Math.PI
    }
    const gliding = Math.sin(t * 0.6 + spec.glidePhase) > 0.3
    const flap = gliding ? 0.14 : Math.sin(t * spec.beat + spec.glidePhase) * 0.62
    if (leftWing.current) leftWing.current.rotation.x = flap
    if (rightWing.current) rightWing.current.rotation.x = -flap
  })

  return (
    <group ref={rootRef} scale={spec.scale}>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.045, 0.24, 4, 8]} />
        <meshStandardMaterial color="#34333a" roughness={0.8} />
      </mesh>
      <group ref={leftWing} position={[0, 0.01, -0.04]}>
        <mesh position={[0, 0, -0.22]}>
          <boxGeometry args={[0.14, 0.015, 0.42]} />
          <meshStandardMaterial color="#3e3c45" roughness={0.85} />
        </mesh>
      </group>
      <group ref={rightWing} position={[0, 0.01, 0.04]}>
        <mesh position={[0, 0, 0.22]}>
          <boxGeometry args={[0.14, 0.015, 0.42]} />
          <meshStandardMaterial color="#3e3c45" roughness={0.85} />
        </mesh>
      </group>
    </group>
  )
}

export default function NatureAndBirds({
  textures,
  simRef,
}: {
  textures: UrbanTextureSet
  simRef: MutableRefObject<SimSnapshot>
}) {
  const scrollRef = useRef<THREE.Group>(null)

  useFrame(() => {
    if (!scrollRef.current) return
    scrollRef.current.position.x = -(simRef.current.worldOffset % BLOCK_SPAN)
  })

  return (
    <>
      <group ref={scrollRef}>
        {[-BLOCK_SPAN, 0, BLOCK_SPAN].map((chunkX) => (
          <group key={chunkX} position={[chunkX, 0, 0]}>
            {TREES.map((spec, idx) => (
              <TreeWithBird key={`${chunkX}-${idx}`} spec={spec} textures={textures} simRef={simRef} />
            ))}
          </group>
        ))}
      </group>

      {FLYERS.map((f, i) => (
        <FlyingBird key={i} spec={f} simRef={simRef} />
      ))}
    </>
  )
}