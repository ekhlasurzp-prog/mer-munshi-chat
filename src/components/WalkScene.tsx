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

function SimDriver({ advance, onFirstFrame }: { advance: (dt: number) => void; onFirstFrame: () => void }) {
  const fired = useRef(false)
  useFrame((_, delta) => {
    advance(delta)
    if (!fired.current) {
      fired.current = true
      onFirstFrame()
    }
  })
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
  onFirstFrame,
}: {
  props: WalkSceneProps
  bubbleElRef: MutableRefObject<HTMLDivElement | null>
  heartsElRef: MutableRefObject<HTMLDivElement | null>
  onBubbleMeta: (b: Pick<BubbleTarget, 'id' | 'text' | 'mine'> | null) => void
  onHeartsToggle: (active: boolean) => void
  onMissingModels: (missing: string[]) => void
  onContextLost: () => void
  onFirstFrame: () => void
}) {
  const { simRef, advance } = useWalkStateMachine(props)
  const textures = useMemo(() => acquireUrbanTextures(), [])
  useEffect(() => () => textures.dispose(), [textures])

  return (
    <>
      <SimDriver advance={advance} onFirstFrame={onFirstFrame} />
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

export default function WalkScene(props: WalkSceneProps) {
  const [bubble, setBubble] = useState<Pick<BubbleTarget, 'id' | 'text' | 'mine'> | null>(null)
  const [hearts, setHearts] = useState(false)
  const [missing, setMissing] = useState<string[]>([])
  const [lost, setLost] = useState(false)
  const [ready, setReady] = useState(false)

  const bubbleElRef = useRef<HTMLDivElement | null>(null)
  const heartsElRef = useRef<HTMLDivElement | null>(null)

  const onMissingModels = useCallback((m: string[]) => setMissing(m), [])
  const onContextLost = useCallback(() => setLost(true), [])
  const onFirstFrame = useCallback(() => setReady(true), [])

  const fallbackView = (
    <div className="grid h-full w-full place-items-center bg-[#dce3ec] p-4 text-center text-xs text-[#17264a]">
      3D scene could not start on this device. Random chat continues normally.
    </div>
  )

  return (
    <div
      role="img"
      aria-label="A 3D urban street where a person walks and asks people to talk"
      className="relative mx-auto aspect-[360/292] w-full max-w-sm overflow-hidden rounded-3xl bg-gradient-to-b from-[#9dc1eb] via-[#dbe6f2] to-[#87909d] shadow-soft"
    >
      {lost ? (
        fallbackView
      ) : (
        <WebGLErrorBoundary fallback={fallbackView}>
          <Canvas
            shadows
            dpr={[1, 1.5]}
            camera={{ fov: 40, near: 0.2, far: 300, position: [0.65, 1.36, 3.25] }}
            gl={{
              antialias: true,
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.05,
            }}
          >
            <SceneWorld
              props={props}
              bubbleElRef={bubbleElRef}
              heartsElRef={heartsElRef}
              onBubbleMeta={setBubble}
              onHeartsToggle={setHearts}
              onMissingModels={onMissingModels}
              onContextLost={onContextLost}
              onFirstFrame={onFirstFrame}
            />
          </Canvas>
        </WebGLErrorBoundary>
      )}

      {!ready && !lost && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-gradient-to-b from-[#9dc1eb]/85 via-[#dbe6f2]/85 to-[#87909d]/85">
          <span className="rounded-full bg-white/85 px-4 py-1.5 text-xs font-medium text-[#17264a] shadow-sm">
            Loading 3D scene...
          </span>
        </div>
      )}

      <DialogueDomLayer
        bubble={bubble}
        hearts={hearts}
        bubbleElRef={bubbleElRef}
        heartsElRef={heartsElRef}
      />

      {missing.length > 0 && (
        <div className="pointer-events-none absolute inset-x-2 bottom-2 rounded-xl bg-black/70 px-3 py-2 text-center text-[11px] text-white">
          Place rigged character GLBs in <code>public/models/characters/</code> (minimum:{' '}
          <code>hero-male.glb</code> &amp; <code>hero-female.glb</code>).
        </div>
      )}
    </div>
  )
}