import { Component, type MutableRefObject, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import CinematicCamera from './scene3d/CinematicCamera'
import { DialogueDomLayer, DialogueProjector } from './scene3d/DialogueOverlay'
import HumanCharacters from './scene3d/HumanCharacters'
import NatureAndBirds from './scene3d/NatureAndBirds'
import PerformanceManager from './scene3d/PerformanceManager'
import { acquireUrbanTextures } from './scene3d/proceduralTextures'
import SkyAndAtmosphere from './scene3d/SkyAndAtmosphere'
import { type BubbleTarget, type WalkSceneProps } from './scene3d/types'
import UrbanEnvironment from './scene3d/UrbanEnvironment'
import { useWalkStateMachine } from './scene3d/useWalkStateMachine'

class WebGLErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function SimDriver({ advance }: { advance: (dt: number) => void }) {
  useFrame((_, delta) => advance(delta))
  return null
}

function SceneWorld({
  props,
  bubbleElRef,
  heartsElRef,
  onBubbleMeta,
  onHeartsToggle,
  onMissingModels,
  onContextLost,
}: {
  props: WalkSceneProps
  bubbleElRef: MutableRefObject<HTMLDivElement | null>
  heartsElRef: MutableRefObject<HTMLDivElement | null>
  onBubbleMeta: (b: Pick<BubbleTarget, 'id' | 'text' | 'mine'> | null) => void
  onHeartsToggle: (active: boolean) => void
  onMissingModels: (missing: string[]) => void
  onContextLost: () => void
}) {
  const { simRef, advance } = useWalkStateMachine(props)
  const textures = useMemo(() => acquireUrbanTextures(), [])
  useEffect(() => () => textures.dispose(), [textures])

  return (
    <>
      <SimDriver advance={advance} />
      <PerformanceManager onContextLost={onContextLost} />
      <CinematicCamera simRef={simRef} />
      <SkyAndAtmosphere textures={textures} simRef={simRef} />
      <UrbanEnvironment textures={textures} simRef={simRef} />
      <NatureAndBirds textures={textures} simRef={simRef} />
      <HumanCharacters meGender={props.me} simRef={simRef} onMissingModels={onMissingModels} />
      <DialogueProjector
        simRef={simRef}
        bubbleElRef={bubbleElRef}
        heartsElRef={heartsElRef}
        onBubbleMeta={onBubbleMeta}
        onHeartsToggle={onHeartsToggle}
      />
    </>
  )
}

// Instant street backdrop visible at 0ms before WebGL renders its first frame (never blank white!)
function InstantBackdrop() {
  return (
    <svg viewBox="0 0 360 292" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id="ws-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4f88c9" />
          <stop offset="65%" stopColor="#bdd5ee" />
          <stop offset="100%" stopColor="#e5dfd2" />
        </linearGradient>
      </defs>
      <rect width="360" height="215" fill="url(#ws-sky)" />
      <rect x="12" y="52" width="78" height="163" fill="#a86853" />
      <rect x="96" y="34" width="84" height="181" fill="#c7bcab" />
      <rect x="188" y="46" width="88" height="169" fill="#5b7fa6" />
      <rect x="282" y="60" width="70" height="155" fill="#9e624e" />
      <rect x="0" y="212" width="360" height="44" fill="#c2bbb0" />
      <rect x="0" y="252" width="360" height="6" fill="#c9a64d" />
      <rect x="0" y="258" width="360" height="34" fill="#3b3e45" />
      <circle cx="315" cy="112" r="34" fill="#467a3b" />
      <rect x="311" y="138" width="8" height="76" fill="#593f2e" />
    </svg>
  )
}

export default function WalkScene(props: WalkSceneProps) {
  const [bubble, setBubble] = useState<Pick<BubbleTarget, 'id' | 'text' | 'mine'> | null>(null)
  const [hearts, setHearts] = useState(false)
  const [missing, setMissing] = useState<string[]>([])
  const [lost, setLost] = useState(false)

  const bubbleElRef = useRef<HTMLDivElement | null>(null)
  const heartsElRef = useRef<HTMLDivElement | null>(null)

  const onMissingModels = useCallback((m: string[]) => setMissing(m), [])
  const onContextLost = useCallback(() => setLost(true), [])

  const fallbackView = (
    <div className="grid h-full w-full place-items-center bg-[#dce3ec] p-4 text-center text-xs text-[#17264a]">
      3D scene could not start on this device. Random chat continues normally.
    </div>
  )

  return (
    <div
      role="img"
      aria-label="A 3D urban street where a person walks and asks people to talk"
      className="relative mx-auto aspect-[360/292] w-full max-w-sm overflow-hidden rounded-3xl bg-[#9dc1eb] shadow-soft"
    >
      <InstantBackdrop />

      {lost ? (
        fallbackView
      ) : (
        <WebGLErrorBoundary fallback={fallbackView}>
          <Canvas
            dpr={[1, 1.25]}
            camera={{ fov: 40, near: 0.2, far: 300, position: [0.65, 1.36, 3.25] }}
            gl={{
              antialias: true,
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.05,
            }}
            className="relative z-10"
          >
            <SceneWorld
              props={props}
              bubbleElRef={bubbleElRef}
              heartsElRef={heartsElRef}
              onBubbleMeta={setBubble}
              onHeartsToggle={setHearts}
              onMissingModels={onMissingModels}
              onContextLost={onContextLost}
            />
          </Canvas>
        </WebGLErrorBoundary>
      )}

      <div className="relative z-20">
        <DialogueDomLayer
          bubble={bubble}
          hearts={hearts}
          bubbleElRef={bubbleElRef}
          heartsElRef={heartsElRef}
        />
      </div>

      {missing.length > 0 && (
        <div className="pointer-events-none absolute inset-x-2 bottom-2 z-20 rounded-xl bg-black/70 px-3 py-2 text-center text-[11px] text-white">
          Place rigged character GLBs in <code>public/models/characters/</code> (minimum:{' '}
          <code>hero-male.glb</code> &amp; <code>hero-female.glb</code>).
        </div>
      )}
    </div>
  )
}