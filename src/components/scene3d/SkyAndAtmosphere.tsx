import '@react-three/fiber'
import { type MutableRefObject, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { UrbanTextureSet } from './proceduralTextures'
import type { SimSnapshot } from './types'

const SKY_VERT = `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const SKY_FRAG = `
varying vec3 vWorldDir;
uniform vec3 uSunDir;
void main() {
  float h = clamp(vWorldDir.y, -0.1, 1.0);
  vec3 zenith = vec3(0.22, 0.47, 0.78);
  vec3 mid = vec3(0.56, 0.74, 0.91);
  vec3 horizon = vec3(0.90, 0.87, 0.81);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.28, h));
  col = mix(col, zenith, smoothstep(0.22, 0.85, h));

  float sunAmt = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
  col += vec3(1.0, 0.92, 0.75) * pow(sunAmt, 12.0) * 0.38;
  col += vec3(1.0, 0.98, 0.90) * pow(sunAmt, 200.0) * 0.85;
  gl_FragColor = vec4(col, 1.0);
}
`

const CLOUDS = [
  { x0: -48, y: 26, z: -95, w: 36, h: 16, v: 0.45 },
  { x0: 12, y: 31, z: -125, w: 46, h: 20, v: 0.32 },
  { x0: 68, y: 22, z: -85, w: 32, h: 14, v: 0.55 },
  { x0: -18, y: 36, z: -150, w: 54, h: 22, v: 0.26 },
]

export default function SkyAndAtmosphere({
  textures,
  simRef,
}: {
  textures: UrbanTextureSet
  simRef: MutableRefObject<SimSnapshot>
}) {
  const cloudRefs = useRef<(THREE.Mesh | null)[]>([])
  const sunDir = useMemo(() => new THREE.Vector3(24, 19, -28).normalize(), [])

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        uniforms: { uSunDir: { value: sunDir } },
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [sunDir]
  )

  useFrame(() => {
    const t = simRef.current.clock
    const far = simRef.current.worldOffset
    CLOUDS.forEach((c, i) => {
      const m = cloudRefs.current[i]
      if (!m) return
      const span = 180
      const raw = c.x0 + t * c.v - far * 0.04
      m.position.x = ((((raw + span / 2) % span) + span) % span) - span / 2
    })
  })

  return (
    <>
      <fog attach="fog" args={['#e3dfd5', 38, 220]} />
      <mesh material={skyMat} frustumCulled={false}>
        <sphereGeometry args={[280, 20, 14]} />
      </mesh>

      <hemisphereLight args={['#b3d4f7', '#968674', 1.05]} />
      <directionalLight
        position={[16, 20, 14]}
        intensity={2.0}
        color="#fff2d9"
        castShadow
        shadow-mapSize-width={512}
        shadow-mapSize-height={512}
        shadow-bias={-0.0005}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-2}
        shadow-camera-near={2}
        shadow-camera-far={44}
      />
      <directionalLight position={[-10, 8, -8]} intensity={0.55} color="#b7d2f5" />

      {CLOUDS.map((c, i) => (
        <mesh
          key={i}
          ref={(el) => {
            cloudRefs.current[i] = el
          }}
          position={[c.x0, c.y, c.z]}
        >
          <planeGeometry args={[c.w, c.h]} />
          <meshBasicMaterial map={textures.cloudMap} transparent opacity={0.86} depthWrite={false} fog={false} />
        </mesh>
      ))}
    </>
  )
}