import '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { UrbanTextureSet } from './proceduralTextures'
import type { SimSnapshot } from './types'

const BLOCK_SPAN = 48

interface BuildingSpec {
  x: number
  w: number
  h: number
  d: number
  kind: 'brick' | 'stone' | 'plaster' | 'glass'
  awning: string
  signIdx: number
}

const BUILDINGS: BuildingSpec[] = [
  { x: -20, w: 7.4, h: 11.5, d: 6.5, kind: 'brick', awning: '#c9463d', signIdx: 0 },
  { x: -12.2, w: 6.8, h: 14.2, d: 7.0, kind: 'stone', awning: '#2f7d5f', signIdx: 1 },
  { x: -4.8, w: 7.2, h: 17.5, d: 6.8, kind: 'glass', awning: '#2d5fae', signIdx: 2 },
  { x: 2.8, w: 6.9, h: 12.6, d: 6.6, kind: 'plaster', awning: '#c98a2b', signIdx: 3 },
  { x: 10.2, w: 7.6, h: 15.0, d: 7.2, kind: 'brick', awning: '#2f7d5f', signIdx: 0 },
  { x: 18.2, w: 7.0, h: 13.4, d: 6.4, kind: 'stone', awning: '#c9463d', signIdx: 1 },
]

const GOODS_COLORS = ['#d95f43', '#3b82c4', '#e3b341', '#4aa372']

function Building({ spec, textures }: { spec: BuildingSpec; textures: UrbanTextureSet }) {
  const wallMap =
    spec.kind === 'brick' ? textures.brickMap : spec.kind === 'stone' ? textures.stoneMap : textures.plasterMap

  const zFront = -3.4
  const signTex = textures.shopSigns[spec.signIdx % textures.shopSigns.length]
  const winW = spec.w - 2.2

  return (
    <group position={[spec.x, 0, zFront - spec.d / 2]}>
      {/* Main building with tiled architectural windows baked into texture */}
      <mesh position={[0, spec.h / 2, 0]}>
        <boxGeometry args={[spec.w, spec.h, spec.d]} />
        {spec.kind === 'glass' ? (
          <meshStandardMaterial color="#4e79a8" roughness={0.18} metalness={0.6} />
        ) : (
          <meshStandardMaterial map={wallMap} roughness={0.85} />
        )}
      </mesh>

      {/* Roof cornice + rooftop tank */}
      <mesh position={[0, spec.h + 0.18, 0]}>
        <boxGeometry args={[spec.w + 0.25, 0.36, spec.d + 0.25]} />
        <meshStandardMaterial color="#cfc7b6" roughness={0.75} />
      </mesh>
      <mesh position={[-spec.w * 0.22, spec.h + 0.92, 0.6]}>
        <cylinderGeometry args={[0.55, 0.55, 1.15, 10]} />
        <meshStandardMaterial color={spec.signIdx % 2 === 0 ? '#185994' : '#24272c'} roughness={0.5} />
      </mesh>

      {/* Ground-floor storefront frame */}
      <mesh position={[0, 1.65, spec.d / 2 + 0.02]}>
        <boxGeometry args={[spec.w - 0.3, 3.3, 0.08]} />
        <meshStandardMaterial color="#3c3029" roughness={0.8} />
      </mesh>

      {/* Shop interior with shelves & goods behind tinted glass */}
      <group position={[-0.55, 1.45, spec.d / 2 + 0.06]}>
        <mesh position={[0, 0, -0.02]}>
          <planeGeometry args={[winW, 2.2]} />
          <meshStandardMaterial color="#e6d6bc" emissive="#ffd99e" emissiveIntensity={0.25} roughness={0.9} />
        </mesh>
        <mesh position={[0, -0.78, 0.02]}>
          <boxGeometry args={[winW - 0.3, 0.45, 0.08]} />
          <meshStandardMaterial color="#734c2e" roughness={0.75} />
        </mesh>
        {[-0.9, -0.3, 0.3, 0.9].map((gx, gi) => (
          <mesh key={gi} position={[gx, 0.22, 0.02]}>
            <boxGeometry args={[0.26, 0.24, 0.06]} />
            <meshStandardMaterial color={GOODS_COLORS[(gi + spec.signIdx) % GOODS_COLORS.length]} roughness={0.6} />
          </mesh>
        ))}
        <mesh position={[0, 0, 0.06]}>
          <planeGeometry args={[winW, 2.2]} />
          <meshStandardMaterial color="#87b2db" transparent opacity={0.32} roughness={0.12} metalness={0.65} />
        </mesh>
      </group>

      {/* Shop door */}
      <mesh position={[spec.w / 2 - 0.9, 1.25, spec.d / 2 + 0.08]}>
        <planeGeometry args={[1.05, 2.4]} />
        <meshStandardMaterial color="#6b4b32" roughness={0.6} />
      </mesh>

      {/* Bengali shop signboard */}
      <mesh position={[0, 3.45, spec.d / 2 + 0.16]}>
        <boxGeometry args={[spec.w - 1.1, 0.72, 0.12]} />
        <meshStandardMaterial color="#2b303a" roughness={0.7} />
      </mesh>
      <mesh position={[0, 3.45, spec.d / 2 + 0.23]}>
        <planeGeometry args={[spec.w - 1.22, 0.62]} />
        <meshStandardMaterial map={signTex} roughness={0.5} />
      </mesh>

      {/* Awning */}
      <mesh position={[0, 2.88, spec.d / 2 + 0.42]} rotation={[0.38, 0, 0]}>
        <boxGeometry args={[spec.w - 0.15, 0.12, 0.92]} />
        <meshStandardMaterial color={spec.awning} roughness={0.75} />
      </mesh>
    </group>
  )
}

function StreetLamp({ x, textures }: { x: number; textures: UrbanTextureSet }) {
  return (
    <group position={[x, 0, 0.62]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <planeGeometry args={[0.6, 0.6]} />
        <meshBasicMaterial map={textures.contactShadowMap} transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <mesh position={[0, 2.6, 0]}>
        <cylinderGeometry args={[0.045, 0.07, 5.2, 8]} />
        <meshStandardMaterial color="#343b4d" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh position={[0.35, 5.15, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.03, 0.035, 0.72, 6]} />
        <meshStandardMaterial color="#343b4d" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh position={[0.68, 5.08, 0]}>
        <boxGeometry args={[0.32, 0.1, 0.18]} />
        <meshStandardMaterial color="#434b5e" metalness={0.5} roughness={0.4} />
      </mesh>
    </group>
  )
}

function OverheadWires() {
  const geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-14, 4.9, 0.62),
      new THREE.Vector3(-5, 4.35, 0.62),
      new THREE.Vector3(4, 4.9, 0.62),
      new THREE.Vector3(12, 4.4, 0.62),
      new THREE.Vector3(20, 4.9, 0.62),
    ])
    return new THREE.TubeGeometry(curve, 18, 0.016, 4, false)
  }, [])
  useEffect(() => () => geo.dispose(), [geo])

  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color="#1f2229" roughness={0.7} />
    </mesh>
  )
}

function ParkBench({ x, z, textures }: { x: number; z: number; textures: UrbanTextureSet }) {
  return (
    <group position={[x, 0, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <planeGeometry args={[1.65, 0.72]} />
        <meshBasicMaterial map={textures.contactShadowMap} transparent opacity={0.5} depthWrite={false} />
      </mesh>
      {[-0.55, 0.55].map((lx) => (
        <mesh key={lx} position={[lx, 0.24, 0]}>
          <boxGeometry args={[0.06, 0.48, 0.48]} />
          <meshStandardMaterial color="#2c3038" metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 0.46, 0.02]}>
        <boxGeometry args={[1.45, 0.06, 0.46]} />
        <meshStandardMaterial color="#8a5a34" roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.76, -0.2]} rotation={[-0.14, 0, 0]}>
        <boxGeometry args={[1.45, 0.34, 0.05]} />
        <meshStandardMaterial color="#8a5a34" roughness={0.78} />
      </mesh>
    </group>
  )
}

function DistantSkyline() {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const count = 28
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useEffect(() => {
    const inst = meshRef.current
    if (!inst) return
    for (let i = 0; i < count; i++) {
      const x = -120 + i * 9 + ((i * 17) % 5)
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
      <meshStandardMaterial color="#a6b6cc" roughness={0.95} />
    </instancedMesh>
  )
}

export default function UrbanEnvironment({
  textures,
  simRef,
}: {
  textures: UrbanTextureSet
  simRef: MutableRefObject<SimSnapshot>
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

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 4.6]}>
        <planeGeometry args={[160, 7.6]} />
        <meshStandardMaterial map={textures.asphaltMap} roughness={0.86} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, -1.3]}>
        <planeGeometry args={[160, 4.2]} />
        <meshStandardMaterial map={textures.sidewalkMap} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.03, 0.82]}>
        <boxGeometry args={[160, 0.1, 0.22]} />
        <meshStandardMaterial map={textures.curbMap} roughness={0.82} />
      </mesh>

      <group ref={scrollRef}>
        {[0, BLOCK_SPAN].map((chunkX) => (
          <group key={chunkX} position={[chunkX, 0, 0]}>
            {[-18, -9, 0, 9, 18].map((dx) => (
              <mesh key={dx} rotation={[-Math.PI / 2, 0, 0]} position={[dx, -0.008, 4.4]}>
                <planeGeometry args={[4.2, 0.16]} />
                <meshStandardMaterial color="#ece8dc" roughness={0.8} />
              </mesh>
            ))}

            {BUILDINGS.map((b, i) => (
              <Building key={`${chunkX}-${i}`} spec={b} textures={textures} />
            ))}

            <StreetLamp x={-14} textures={textures} />
            <StreetLamp x={4} textures={textures} />
            <StreetLamp x={20} textures={textures} />
            <OverheadWires />
            <ParkBench x={-6.5} z={-2.5} textures={textures} />
            <ParkBench x={12.5} z={-2.5} textures={textures} />
          </group>
        ))}
      </group>
    </>
  )
}