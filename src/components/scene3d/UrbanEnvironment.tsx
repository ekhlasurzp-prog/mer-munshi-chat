import '@react-three/fiber'
import { type MutableRefObject, useEffect, useMemo, useRef } from 'react'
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
  balcony: boolean
  signIdx: number
}

const BUILDINGS: BuildingSpec[] = [
  { x: -20, w: 7.4, h: 11.5, d: 6.5, kind: 'brick', awning: '#c9463d', balcony: true, signIdx: 0 },
  { x: -12.2, w: 6.8, h: 14.2, d: 7.0, kind: 'stone', awning: '#2f7d5f', balcony: false, signIdx: 1 },
  { x: -4.8, w: 7.2, h: 17.5, d: 6.8, kind: 'glass', awning: '#2d5fae', balcony: false, signIdx: 2 },
  { x: 2.8, w: 6.9, h: 12.6, d: 6.6, kind: 'plaster', awning: '#c98a2b', balcony: true, signIdx: 3 },
  { x: 10.2, w: 7.6, h: 15.0, d: 7.2, kind: 'brick', awning: '#2f7d5f', balcony: true, signIdx: 0 },
  { x: 18.2, w: 7.0, h: 13.4, d: 6.4, kind: 'stone', awning: '#c9463d', balcony: false, signIdx: 1 },
]

const GOODS_COLORS = ['#d95f43', '#3b82c4', '#e3b341', '#4aa372', '#c4588a', '#f0e7d8']

function Building({ spec, textures }: { spec: BuildingSpec; textures: UrbanTextureSet }) {
  const wallMap =
    spec.kind === 'brick' ? textures.brickMap : spec.kind === 'stone' ? textures.stoneMap : textures.plasterMap

  const rows = Math.floor((spec.h - 4.4) / 2.6)
  const cols = Math.max(2, Math.floor((spec.w - 1.2) / 1.85))
  const zFront = -3.4
  const signTex = textures.shopSigns[spec.signIdx % textures.shopSigns.length]
  const winW = spec.w - 2.2

  return (
    <group position={[spec.x, 0, zFront - spec.d / 2]}>
      {/* Main building volume */}
      <mesh position={[0, spec.h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[spec.w, spec.h, spec.d]} />
        {spec.kind === 'glass' ? (
          <meshStandardMaterial color="#4e79a8" roughness={0.14} metalness={0.68} />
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

      {/* Roof cornice + water tank + AC */}
      <mesh position={[0, spec.h + 0.18, 0]} castShadow>
        <boxGeometry args={[spec.w + 0.25, 0.36, spec.d + 0.25]} />
        <meshStandardMaterial color="#cfc7b6" roughness={0.75} />
      </mesh>
      <mesh position={[-spec.w * 0.22, spec.h + 0.92, 0.6]} castShadow>
        <cylinderGeometry args={[0.55, 0.55, 1.15, 12]} />
        <meshStandardMaterial color={spec.signIdx % 2 === 0 ? '#185994' : '#24272c'} roughness={0.45} />
      </mesh>
      <mesh position={[spec.w * 0.22, spec.h + 0.58, 0.9]} castShadow>
        <boxGeometry args={[0.9, 0.55, 0.45]} />
        <meshStandardMaterial color="#dcdad2" roughness={0.65} />
      </mesh>

      {/* Storefront frame */}
      <mesh position={[0, 1.65, spec.d / 2 + 0.02]} receiveShadow>
        <boxGeometry args={[spec.w - 0.3, 3.3, 0.08]} />
        <meshStandardMaterial color="#3c3029" roughness={0.8} />
      </mesh>

      {/* Prompt #56: Real shop interior with warm lit wall, shelves, goods & counter behind reflective glass */}
      <group position={[-0.55, 1.45, spec.d / 2 + 0.06]}>
        <mesh position={[0, 0, -0.02]}>
          <planeGeometry args={[winW, 2.2]} />
          <meshStandardMaterial color="#e6d6bc" emissive="#ffd99e" emissiveIntensity={0.28} roughness={0.9} />
        </mesh>
        {/* Wooden counter & shelves */}
        <mesh position={[0, -0.78, 0.02]}>
          <boxGeometry args={[winW - 0.3, 0.45, 0.08]} />
          <meshStandardMaterial color="#734c2e" roughness={0.75} />
        </mesh>
        {[0.1, 0.58].map((sy, si) => (
          <group key={si} position={[0, sy, 0.01]}>
            <mesh>
              <boxGeometry args={[winW - 0.4, 0.05, 0.08]} />
              <meshStandardMaterial color="#593a24" roughness={0.8} />
            </mesh>
            {[-1.2, -0.7, -0.2, 0.3, 0.8, 1.2].map((gx, gi) => (
              <mesh key={gi} position={[gx, 0.14, 0.02]}>
                <boxGeometry args={[0.24, 0.22, 0.06]} />
                <meshStandardMaterial color={GOODS_COLORS[(gi + si + spec.signIdx) % GOODS_COLORS.length]} roughness={0.6} />
              </mesh>
            ))}
          </group>
        ))}
        {/* Reflective tinted storefront glass pane */}
        <mesh position={[0, 0, 0.06]}>
          <planeGeometry args={[winW, 2.2]} />
          <meshStandardMaterial color="#87b2db" transparent opacity={0.34} roughness={0.08} metalness={0.72} />
        </mesh>
      </group>

      {/* Shop door */}
      <mesh position={[spec.w / 2 - 0.9, 1.25, spec.d / 2 + 0.08]}>
        <planeGeometry args={[1.05, 2.4]} />
        <meshStandardMaterial color="#6b4b32" roughness={0.6} />
      </mesh>
      <mesh position={[spec.w / 2 - 1.26, 1.2, spec.d / 2 + 0.1]}>
        <boxGeometry args={[0.04, 0.16, 0.04]} />
        <meshStandardMaterial color="#d4b259" metalness={0.8} roughness={0.25} />
      </mesh>

      {/* Bengali shop signboard */}
      <mesh position={[0, 3.45, spec.d / 2 + 0.16]} castShadow>
        <boxGeometry args={[spec.w - 1.1, 0.72, 0.12]} />
        <meshStandardMaterial color="#2b303a" roughness={0.7} />
      </mesh>
      <mesh position={[0, 3.45, spec.d / 2 + 0.23]}>
        <planeGeometry args={[spec.w - 1.22, 0.62]} />
        <meshStandardMaterial map={signTex} roughness={0.5} />
      </mesh>

      {/* Awning */}
      <mesh position={[0, 2.88, spec.d / 2 + 0.42]} rotation={[0.38, 0, 0]} castShadow>
        <boxGeometry args={[spec.w - 0.15, 0.12, 0.92]} />
        <meshStandardMaterial color={spec.awning} roughness={0.75} />
      </mesh>

      {/* Upper windows + balconies */}
      {spec.kind !== 'glass' &&
        Array.from({ length: rows }).map((_, r) =>
          Array.from({ length: cols }).map((__, c) => {
            const wx = -spec.w / 2 + 1.0 + c * ((spec.w - 2.0) / Math.max(1, cols - 1))
            const wy = 4.65 + r * 2.5
            const hasBalc = spec.balcony && c === 1 && r % 2 === 0
            return (
              <group key={`${r}-${c}`} position={[wx, wy, spec.d / 2 + 0.03]}>
                <mesh>
                  <boxGeometry args={[1.02, 1.32, 0.06]} />
                  <meshStandardMaterial color="#ece5d8" roughness={0.7} />
                </mesh>
                <mesh position={[0, 0, 0.035]}>
                  <planeGeometry args={[0.84, 1.12]} />
                  <meshStandardMaterial color="#4b79ad" roughness={0.1} metalness={0.62} />
                </mesh>
                <mesh position={[0, -0.7, 0.08]}>
                  <boxGeometry args={[1.14, 0.08, 0.16]} />
                  <meshStandardMaterial color="#cfc7b6" roughness={0.8} />
                </mesh>
                {hasBalc && (
                  <group position={[0, -0.68, 0.42]}>
                    <mesh castShadow receiveShadow>
                      <boxGeometry args={[1.38, 0.1, 0.72]} />
                      <meshStandardMaterial color="#cfc7b6" roughness={0.82} />
                    </mesh>
                    <mesh position={[0, 0.42, 0.34]}>
                      <boxGeometry args={[1.38, 0.06, 0.05]} />
                      <meshStandardMaterial color="#2e3440" metalness={0.5} roughness={0.5} />
                    </mesh>
                    {[-0.62, -0.22, 0.22, 0.62].map((bx) => (
                      <mesh key={bx} position={[bx, 0.21, 0.34]}>
                        <boxGeometry args={[0.04, 0.42, 0.04]} />
                        <meshStandardMaterial color="#2e3440" metalness={0.5} roughness={0.5} />
                      </mesh>
                    ))}
                  </group>
                )}
              </group>
            )
          })
        )}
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

function OverheadWires() {
  const geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-14, 4.9, 0.62),
      new THREE.Vector3(-5, 4.35, 0.62),
      new THREE.Vector3(4, 4.9, 0.62),
      new THREE.Vector3(12, 4.4, 0.62),
      new THREE.Vector3(20, 4.9, 0.62),
    ])
    return new THREE.TubeGeometry(curve, 24, 0.016, 4, false)
  }, [])
  useEffect(() => () => geo.dispose(), [geo])

  return (
    <group>
      <mesh geometry={geo}>
        <meshStandardMaterial color="#1f2229" roughness={0.7} />
      </mesh>
      <mesh geometry={geo} position={[0, -0.14, 0.06]}>
        <meshStandardMaterial color="#252830" roughness={0.7} />
      </mesh>
    </group>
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
        <mesh key={lx} position={[lx, 0.24, 0]} castShadow>
          <boxGeometry args={[0.06, 0.48, 0.48]} />
          <meshStandardMaterial color="#2c3038" metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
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
      <meshStandardMaterial color="#a6b6cc" roughness={0.95} metalness={0.05} />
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

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 4.6]} receiveShadow>
        <planeGeometry args={[180, 7.6]} />
        <meshStandardMaterial
          map={textures.asphaltMap}
          roughnessMap={textures.asphaltRoughness}
          bumpMap={textures.asphaltBump}
          bumpScale={0.025}
          roughness={0.88}
          metalness={0.06}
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
      <mesh position={[0, 0.03, 0.82]} receiveShadow castShadow>
        <boxGeometry args={[180, 0.1, 0.22]} />
        <meshStandardMaterial map={textures.curbMap} roughness={0.82} />
      </mesh>

      <group ref={scrollRef}>
        {[-BLOCK_SPAN, 0, BLOCK_SPAN].map((chunkX) => (
          <group key={chunkX} position={[chunkX, 0, 0]}>
            {[-18, -9, 0, 9, 18].map((dx) => (
              <mesh key={dx} rotation={[-Math.PI / 2, 0, 0]} position={[dx, -0.008, 4.4]}>
                <planeGeometry args={[4.2, 0.16]} />
                <meshStandardMaterial color="#ece8dc" roughness={0.8} />
              </mesh>
            ))}

            {[-10, 8].map((dx) => (
              <mesh key={`dr-${dx}`} rotation={[-Math.PI / 2, 0, 0]} position={[dx, -0.009, 1.1]}>
                <planeGeometry args={[0.72, 0.36]} />
                <meshStandardMaterial color="#252830" metalness={0.6} roughness={0.5} />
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