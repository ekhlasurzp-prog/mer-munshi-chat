import '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { UrbanTextureSet } from './proceduralTextures'
import type { SimSnapshot } from './types'

const BLOCK_SPAN = 48 // meters per repeating street block

interface BuildingSpec {
  x: number
  w: number
  h: number
  d: number
  kind: 'brick' | 'stone' | 'plaster' | 'glass'
  awning: string
}

const BUILDINGS: BuildingSpec[] = [
  { x: -20, w: 7.4, h: 11.5, d: 6.5, kind: 'brick', awning: '#c9463d' },
  { x: -12.2, w: 6.8, h: 14.2, d: 7.0, kind: 'stone', awning: '#2f7d5f' },
  { x: -4.8, w: 7.2, h: 17.5, d: 6.8, kind: 'glass', awning: '#2d5fae' },
  { x: 2.8, w: 6.9, h: 12.6, d: 6.6, kind: 'plaster', awning: '#c98a2b' },
  { x: 10.2, w: 7.6, h: 15.0, d: 7.2, kind: 'brick', awning: '#2f7d5f' },
  { x: 18.2, w: 7.0, h: 13.4, d: 6.4, kind: 'stone', awning: '#c9463d' },
]

function Building({ spec, textures }: { spec: BuildingSpec; textures: UrbanTextureSet }) {
  const wallMap =
    spec.kind === 'brick' ? textures.brickMap : spec.kind === 'stone' ? textures.stoneMap : textures.plasterMap

  const rows = Math.floor((spec.h - 4.2) / 2.6)
  const cols = Math.max(2, Math.floor((spec.w - 1.2) / 1.85))
  const zFront = -3.4

  return (
    <group position={[spec.x, 0, zFront - spec.d / 2]}>
      {/* Main building volume */}
      <mesh position={[0, spec.h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[spec.w, spec.h, spec.d]} />
        {spec.kind === 'glass' ? (
          <meshStandardMaterial color="#4e79a8" roughness={0.14} metalness={0.65} />
        ) : (
          <meshStandardMaterial
            map={wallMap}
            bumpMap={spec.kind === 'brick' ? textures.brickBump : undefined}
            bumpScale={0.04}
            roughness={0.85}
            metalness={0.05}
          />
        )}
      </mesh>

      {/* Roof cornice */}
      <mesh position={[0, spec.h + 0.18, 0]} castShadow>
        <boxGeometry args={[spec.w + 0.25, 0.36, spec.d + 0.25]} />
        <meshStandardMaterial color="#cfc7b6" roughness={0.75} />
      </mesh>

      {/* Ground-floor storefront with glass + awning */}
      <mesh position={[0, 1.65, spec.d / 2 + 0.02]} receiveShadow>
        <boxGeometry args={[spec.w - 0.3, 3.3, 0.08]} />
        <meshStandardMaterial color="#3c3029" roughness={0.8} />
      </mesh>
      <mesh position={[-0.55, 1.45, spec.d / 2 + 0.07]}>
        <planeGeometry args={[spec.w - 2.1, 2.2]} />
        <meshStandardMaterial color="#6089b8" roughness={0.12} metalness={0.55} />
      </mesh>
      {/* Door */}
      <mesh position={[spec.w / 2 - 0.9, 1.25, spec.d / 2 + 0.07]}>
        <planeGeometry args={[1.05, 2.4]} />
        <meshStandardMaterial color="#6b4b32" roughness={0.6} />
      </mesh>
      {/* Awning */}
      <mesh position={[0, 2.95, spec.d / 2 + 0.42]} rotation={[0.38, 0, 0]} castShadow>
        <boxGeometry args={[spec.w - 0.15, 0.12, 0.92]} />
        <meshStandardMaterial color={spec.awning} roughness={0.75} />
      </mesh>

      {/* Upper architectural windows */}
      {spec.kind !== 'glass' &&
        Array.from({ length: rows }).map((_, r) =>
          Array.from({ length: cols }).map((__, c) => {
            const wx = -spec.w / 2 + 1.0 + c * ((spec.w - 2.0) / Math.max(1, cols - 1))
            const wy = 4.5 + r * 2.5
            return (
              <group key={`${r}-${c}`} position={[wx, wy, spec.d / 2 + 0.03]}>
                <mesh>
                  <boxGeometry args={[1.02, 1.32, 0.06]} />
                  <meshStandardMaterial color="#ece5d8" roughness={0.7} />
                </mesh>
                <mesh position={[0, 0, 0.035]}>
                  <planeGeometry args={[0.84, 1.12]} />
                  <meshStandardMaterial color="#4b79ad" roughness={0.12} metalness={0.55} />
                </mesh>
                <mesh position={[0, -0.7, 0.08]}>
                  <boxGeometry args={[1.14, 0.08, 0.16]} />
                  <meshStandardMaterial color="#cfc7b6" roughness={0.8} />
                </mesh>
              </group>
            )
          })
        )}
    </group>
  )
}

function StreetLamp({ x }: { x: number }) {
  return (
    <group position={[x, 0, 0.62]}>
      <mesh position={[0, 2.6, 0]} castShadow>
        <cylinderGeometry args={[0.045, 0.07, 5.2, 10]} />
        <meshStandardMaterial color="#343b4d" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh position={[0.35, 5.15, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.03, 0.035, 0.72, 8]} />
        <meshStandardMaterial color="#343b4d" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh position={[0.68, 5.08, 0]}>
        <boxGeometry args={[0.32, 0.1, 0.18]} />
        <meshStandardMaterial color="#434b5e" metalness={0.5} roughness={0.4} />
      </mesh>
    </group>
  )
}

function ParkBench({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      {/* Metal legs */}
      {[-0.55, 0.55].map((lx) => (
        <mesh key={lx} position={[lx, 0.24, 0]} castShadow>
          <boxGeometry args={[0.06, 0.48, 0.48]} />
          <meshStandardMaterial color="#2c3038" metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
      {/* Wooden seat & backrest */}
      <mesh position={[0, 0.46, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[1.45, 0.06, 0.46]} />
        <meshStandardMaterial color="#8a5a34" roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.76, -0.2]} rotation={[-0.14, 0, 0]} castShadow>
        <boxGeometry args={[1.45, 0.34, 0.05]} />
        <meshStandardMaterial color="#8a5a34" roughness={0.78} />
      </mesh>
    </group>
  )
}

// Distant 100–300m skyline silhouettes via single InstancedMesh (1 draw call)
function DistantSkyline() {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const count = 36

  const dummy = useMemo(() => new THREE.Object3D(), [])
  useEffect(() => {
    const inst = meshRef.current
    if (!inst) return
    for (let i = 0; i < count; i++) {
      const x = -140 + i * 8.2 + ((i * 17) % 5)
      const z = -105 - ((i * 29) % 85)
      const w = 6 + ((i * 13) % 7)
      const h = 24 + ((i * 19) % 38)
      const d = 6 + ((i * 7) % 6)
      dummy.position.set(x, h / 2 - 0.5, z)
      dummy.scale.set(w, h, d)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
  }, [dummy])

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#9fb3ce" roughness={0.95} metalness={0.05} />
    </instancedMesh>
  )
}

export default function UrbanEnvironment({
  textures,
  simRef,
}: {
  textures: UrbanTextureSet
  simRef: React.MutableRefObject<SimSnapshot>
}) {
  const scrollRef = useRef<THREE.Group>(null)

  useFrame(() => {
    if (!scrollRef.current) return
    const off = simRef.current.worldOffset % BLOCK_SPAN
    scrollRef.current.position.x = -off
  })

  return (
    <>
      <DistantSkyline />

      {/* Continuous road & sidewalk ground planes extending well beyond camera */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 4.6]} receiveShadow>
        <planeGeometry args={[180, 7.6]} />
        <meshStandardMaterial
          map={textures.asphaltMap}
          roughnessMap={textures.asphaltRoughness}
          bumpMap={textures.asphaltBump}
          bumpScale={0.025}
          roughness={0.85}
          metalness={0.04}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, -1.3]} receiveShadow>
        <planeGeometry args={[180, 4.2]} />
        <meshStandardMaterial
          map={textures.sidewalkMap}
          bumpMap={textures.sidewalkBump}
          bumpScale={0.02}
          roughness={0.9}
        />
      </mesh>
      {/* Painted concrete curb */}
      <mesh position={[0, 0.03, 0.82]} receiveShadow castShadow>
        <boxGeometry args={[180, 0.1, 0.22]} />
        <meshStandardMaterial map={textures.curbMap} roughness={0.82} />
      </mesh>

      {/* Scrolling street blocks (3 seamless copies cover [-48m..+96m]) */}
      <group ref={scrollRef}>
        {[-BLOCK_SPAN, 0, BLOCK_SPAN].map((chunkX) => (
          <group key={chunkX} position={[chunkX, 0, 0]}>
            {/* Dashed white road lane markings */}
            {[-18, -9, 0, 9, 18].map((dx) => (
              <mesh key={dx} rotation={[-Math.PI / 2, 0, 0]} position={[dx, -0.008, 4.4]}>
                <planeGeometry args={[4.2, 0.16]} />
                <meshStandardMaterial color="#ece8dc" roughness={0.8} />
              </mesh>
            ))}

            {/* Background buildings (25–80m / mid-ground corridor) */}
            {BUILDINGS.map((b, i) => (
              <Building key={`${chunkX}-${i}`} spec={b} textures={textures} />
            ))}

            {/* Street lamps & sidewalk benches */}
            <StreetLamp x={-14} />
            <StreetLamp x={4} />
            <StreetLamp x={20} />
            <ParkBench x={-6.5} z={-2.5} />
            <ParkBench x={12.5} z={-2.5} />
          </group>
        ))}
      </group>
    </>
  )
}