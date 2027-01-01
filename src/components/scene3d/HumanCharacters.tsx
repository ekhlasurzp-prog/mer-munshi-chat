import '@react-three/fiber'
import { type MutableRefObject, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import {
  type CharacterProfile,
  HERO_PROFILE,
  PASSER_DEFS,
  type SimSnapshot,
} from './types'

type ClipKey = 'idle' | 'walk' | 'wave' | 'talk' | 'nod' | 'shake' | 'hug' | 'sit' | 'phone'

interface LoadedCharacter {
  scene: THREE.Object3D
  animations: THREE.AnimationClip[]
}

interface CharacterInstance {
  root: THREE.Group
  mixer: THREE.AnimationMixer
  actions: Partial<Record<ClipKey, THREE.AnimationAction>>
  currentClip: ClipKey | null
  bones: {
    head: THREE.Bone | null
    neck: THREE.Bone | null
    spine: THREE.Bone | null
    rArm: THREE.Bone | null
    rForeArm: THREE.Bone | null
    lArm: THREE.Bone | null
    lForeArm: THREE.Bone | null
  }
  basePose: Record<string, THREE.Euler>
}

const CLIP_MATCHERS: Record<ClipKey, RegExp> = {
  idle: /idle|stand|breath/i,
  walk: /walk|stride|stroll/i,
  wave: /wave|greet/i,
  talk: /talk|speak|chat/i,
  nod: /nod|yes/i,
  shake: /shake|no|decline/i,
  hug: /hug|embrace|handshake/i,
  sit: /sit|bench/i,
  phone: /phone|text|read/i,
}

function findBone(root: THREE.Object3D, pattern: RegExp): THREE.Bone | null {
  let found: THREE.Bone | null = null
  root.traverse((obj) => {
    if (!found && (obj as THREE.Bone).isBone && pattern.test(obj.name)) {
      found = obj as THREE.Bone
    }
  })
  return found
}

function buildCharacterInstance(source: LoadedCharacter, profile: CharacterProfile): CharacterInstance {
  const cloned = cloneSkinned(source.scene)
  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (mesh.isMesh) {
      mesh.castShadow = true
      mesh.receiveShadow = true
      if (mesh.material instanceof THREE.MeshStandardMaterial) {
        const mat = mesh.material.clone() as THREE.MeshStandardMaterial
        mat.envMapIntensity = 0.7
        mesh.material = mat
      }
    }
  })

  // Normalize height to exact real-world meters (1.60m–1.75m) and align feet to Y = 0
  const box = new THREE.Box3().setFromObject(cloned)
  const size = new THREE.Vector3()
  box.getSize(size)
  const scale = size.y > 0.1 ? profile.heightMeters / size.y : 1
  cloned.scale.setScalar(scale)
  const scaledBox = new THREE.Box3().setFromObject(cloned)
  cloned.position.y -= scaledBox.min.y

  const root = new THREE.Group()
  root.add(cloned)

  const mixer = new THREE.AnimationMixer(cloned)
  const actions: Partial<Record<ClipKey, THREE.AnimationAction>> = {}
  for (const clip of source.animations) {
    for (const [key, regex] of Object.entries(CLIP_MATCHERS) as [ClipKey, RegExp][]) {
      if (!actions[key] && regex.test(clip.name)) {
        actions[key] = mixer.clipAction(clip)
      }
    }
  }
  if (actions.idle) actions.idle.play()

  // Supports Mixamo ("mixamorigHead"), VRM/RPM ("Head"), or Blender ("head") bone names
  const bones = {
    head: findBone(cloned, /(^|:|_|\.)Head$/i),
    neck: findBone(cloned, /(^|:|_|\.)Neck$/i),
    spine: findBone(cloned, /(^|:|_|\.)Spine2?$/i),
    rArm: findBone(cloned, /Right(Upper)?Arm|Arm_R|upper_arm\.R/i),
    rForeArm: findBone(cloned, /RightForeArm|RightLowerArm|ForeArm_R|forearm\.R/i),
    lArm: findBone(cloned, /Left(Upper)?Arm|Arm_L|upper_arm\.L/i),
    lForeArm: findBone(cloned, /LeftForeArm|LeftLowerArm|ForeArm_L|forearm\.L/i),
  }

  const basePose: Record<string, THREE.Euler> = {}
  for (const [k, b] of Object.entries(bones)) {
    if (b) basePose[k] = b.rotation.clone()
  }

  return { root, mixer, actions, currentClip: actions.idle ? 'idle' : null, bones, basePose }
}

function switchClip(inst: CharacterInstance, want: ClipKey) {
  const target = inst.actions[want] ? want : inst.actions.idle ? 'idle' : null
  if (!target || target === inst.currentClip) return
  const next = inst.actions[target]
  const prev = inst.currentClip ? inst.actions[inst.currentClip] : undefined
  if (!next) return
  next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play()
  if (prev && prev !== next) prev.crossFadeTo(next, 0.25, true)
  inst.currentClip = target
}

// Procedural bone layer on top of skeletal animation for salam, gaze lowering, head nod/shake
function applyGestureOverrides(
  inst: CharacterInstance,
  opts: { bow: number; hug: number; nod: number; shake: number; wave: number; talk: boolean; t: number }
) {
  const { bones, basePose } = inst
  const resetBone = (k: keyof typeof bones) => {
    const b = bones[k]
    const base = basePose[k]
    if (b && base) b.rotation.copy(base)
  }

  // Lowered gaze + right hand respectfully over chest during salam (man-woman greeting)
  if (opts.bow > 0.02) {
    if (bones.head) bones.head.rotation.x += opts.bow * 0.26
    if (bones.neck) bones.neck.rotation.x += opts.bow * 0.14
    if (bones.spine) bones.spine.rotation.x += opts.bow * 0.09
    if (!inst.actions.hug && bones.rArm && bones.rForeArm) {
      bones.rArm.rotation.x -= opts.bow * 0.55
      bones.rArm.rotation.z += opts.bow * 0.32
      bones.rForeArm.rotation.y -= opts.bow * 1.15
    }
  } else if (opts.hug > 0.02 && !inst.actions.hug) {
    // Same-gender embrace / handshake procedural fallback if no 'hug' clip is embedded in GLB
    if (bones.spine) bones.spine.rotation.x += opts.hug * 0.14
    if (bones.rArm) {
      bones.rArm.rotation.x -= opts.hug * 0.85
      bones.rArm.rotation.z -= opts.hug * 0.25
    }
    if (bones.lArm) {
      bones.lArm.rotation.x -= opts.hug * 0.85
      bones.lArm.rotation.z += opts.hug * 0.25
    }
  } else {
    if (opts.wave > 0.05 && !inst.actions.wave && bones.rArm && bones.rForeArm) {
      bones.rArm.rotation.z += opts.wave * 0.9
      bones.rForeArm.rotation.z += opts.wave * (0.4 + Math.sin(opts.t * 8) * 0.25)
    }
    if (opts.talk && bones.head && !inst.actions.talk) {
      bones.head.rotation.x += Math.sin(opts.t * 6) * 0.05
    }
  }

  if (Math.abs(opts.nod) > 0.02 && bones.head && !inst.actions.nod) {
    bones.head.rotation.x += opts.nod * 0.16
  }
  if (Math.abs(opts.shake) > 0.02 && bones.head && !inst.actions.shake) {
    bones.head.rotation.y += opts.shake * 0.26
  }

  // Keep references used so TypeScript strict doesn't warn on reset helper
  void resetBone
}

export default function HumanCharacters({
  meGender,
  simRef,
  onMissingModels,
}: {
  meGender: 'm' | 'f'
  simRef: MutableRefObject<SimSnapshot>
  onMissingModels: (missing: string[]) => void
}) {
  const [assets, setAssets] = useState<Record<string, LoadedCharacter>>({})

  useEffect(() => {
    let dead = false
    const loader = new GLTFLoader()
    const draco = new DRACOLoader()
    draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/')
    loader.setDRACOLoader(draco)

    const keys = [
      'hero-male',
      'hero-female',
      'male-1',
      'male-2',
      'male-3',
      'male-4',
      'female-1',
      'female-2',
      'female-3',
      'female-4',
    ]

    Promise.all(
      keys.map(
        (key) =>
          new Promise<[string, LoadedCharacter | null]>((resolve) => {
            loader.load(
              `/models/characters/${key}.glb`,
              (gltf: GLTF) => resolve([key, { scene: gltf.scene, animations: gltf.animations }]),
              undefined,
              () => resolve([key, null])
            )
          })
      )
    ).then((results) => {
      if (dead) return
      const loaded: Record<string, LoadedCharacter> = {}
      const missing: string[] = []
      for (const [k, v] of results) {
        if (v) loaded[k] = v
        else missing.push(`${k}.glb`)
      }
      // Fallback: if only hero-male.glb and hero-female.glb are provided, reuse them across NPCs
      if (!loaded['hero-male'] || !loaded['hero-female']) {
        onMissingModels(missing.slice(0, 4))
      } else {
        onMissingModels([])
      }
      setAssets(loaded)
    })

    return () => {
      dead = true
      draco.dispose()
    }
  }, [onMissingModels])

  const resolveAsset = (profile: CharacterProfile): LoadedCharacter | null => {
    return (
      assets[profile.modelKey] ??
      assets[profile.g === 'm' ? 'hero-male' : 'hero-female'] ??
      null
    )
  }

  const heroGroup = useRef<THREE.Group>(null)
  const npcGroup = useRef<THREE.Group>(null)
  const oldGroup = useRef<THREE.Group>(null)
  const passerGroup = useRef<THREE.Group>(null)

  const heroInstRef = useRef<CharacterInstance | null>(null)
  const npcInstRef = useRef<CharacterInstance | null>(null)
  const npcKeyRef = useRef('')
  const oldInstRef = useRef<CharacterInstance | null>(null)
  const oldKeyRef = useRef('')

  // Build Hero instance
  useEffect(() => {
    const grp = heroGroup.current
    if (!grp) return
    grp.clear()
    heroInstRef.current = null
    const prof = HERO_PROFILE[meGender]
    const asset = resolveAsset(prof)
    if (!asset) return
    const inst = buildCharacterInstance(asset, prof)
    grp.add(inst.root)
    heroInstRef.current = inst
    return () => {
      inst.mixer.stopAllAction()
      grp.clear()
    }
  }, [meGender, assets])

  // Build background passersby instances
  const passerInstances = useMemo(() => {
    return PASSER_DEFS.map((p) => {
      const asset = resolveAsset(p.profile)
      if (!asset) return null
      return { def: p, inst: buildCharacterInstance(asset, p.profile) }
    })
  }, [assets])

  useEffect(() => {
    const grp = passerGroup.current
    if (!grp) return
    grp.clear()
    passerInstances.forEach((p) => {
      if (!p) return
      p.inst.root.scale.setScalar(p.def.scale)
      grp.add(p.inst.root)
    })
    return () => {
      passerInstances.forEach((p) => p?.inst.mixer.stopAllAction())
      grp.clear()
    }
  }, [passerInstances])

  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta)
    const sim = simRef.current

    // 1. Hero update
    const hInst = heroInstRef.current
    if (hInst && heroGroup.current) {
      heroGroup.current.position.set(sim.heroX, 0, -0.65)
      heroGroup.current.rotation.y = Math.PI / 2 // facing right (+X) along sidewalk
      const clip: ClipKey =
        sim.walk > 0.25 ? 'walk' : sim.hug > 0.2 ? 'hug' : sim.wave > 0.2 ? 'wave' : sim.heroTalk ? 'talk' : 'idle'
      switchClip(hInst, clip)
      hInst.mixer.update(dt)
      applyGestureOverrides(hInst, {
        bow: sim.bow,
        hug: sim.hug,
        nod: sim.nod,
        shake: 0,
        wave: sim.wave,
        talk: sim.heroTalk,
        t: sim.clock,
      })
    }

    // 2. Current NPC swap & update
    if (npcGroup.current) {
      const key = `${sim.npcIndex}-${sim.npcProfile.id}`
      if (npcKeyRef.current !== key) {
        npcKeyRef.current = key
        npcInstRef.current?.mixer.stopAllAction()
        npcGroup.current.clear()
        npcInstRef.current = null
        const asset = resolveAsset(sim.npcProfile)
        if (asset) {
          const inst = buildCharacterInstance(asset, sim.npcProfile)
          npcGroup.current.add(inst.root)
          npcInstRef.current = inst
        }
      }
      const nInst = npcInstRef.current
      if (nInst) {
        const visible = sim.step !== 'idle'
        npcGroup.current.visible = visible
        if (visible) {
          npcGroup.current.position.set(sim.npcX, 0, -0.65)
          npcGroup.current.rotation.y = -Math.PI / 2 // facing hero (-X)
          const clip: ClipKey =
            sim.npcSit > 0.5
              ? 'sit'
              : sim.npcWalk > 0.25
                ? 'walk'
                : sim.hug > 0.2
                  ? 'hug'
                  : sim.npcBusy > 0.4 && sim.npcAct === 'phone'
                    ? 'phone'
                    : Math.abs(sim.shake) > 0.2
                      ? 'shake'
                      : Math.abs(sim.nod) > 0.2
                        ? 'nod'
                        : sim.npcTalk
                          ? 'talk'
                          : 'idle'
          switchClip(nInst, clip)
          nInst.mixer.update(dt)
          applyGestureOverrides(nInst, {
            bow: sim.bow,
            hug: sim.hug,
            nod: sim.nod,
            shake: sim.shake,
            wave: 0,
            talk: sim.npcTalk,
            t: sim.clock,
          })
        }
      }
    }

    // 3. Departing NPC update
    if (oldGroup.current) {
      const showOld = sim.step !== 'idle' && sim.oldX > -12
      oldGroup.current.visible = showOld
      if (showOld) {
        const oKey = `${sim.oldIndex}-${sim.oldProfile.id}`
        if (oldKeyRef.current !== oKey) {
          oldKeyRef.current = oKey
          oldInstRef.current?.mixer.stopAllAction()
          oldGroup.current.clear()
          oldInstRef.current = null
          const asset = resolveAsset(sim.oldProfile)
          if (asset) {
            const inst = buildCharacterInstance(asset, sim.oldProfile)
            oldGroup.current.add(inst.root)
            oldInstRef.current = inst
          }
        }
        const oInst = oldInstRef.current
        if (oInst) {
          oldGroup.current.position.set(sim.oldX, 0, -0.65 - sim.oldDeep * 0.8)
          oldGroup.current.rotation.y = -Math.PI / 2
          switchClip(oInst, sim.oldSit > 0.5 ? 'sit' : sim.oldWalk > 0.2 ? 'walk' : 'idle')
          oInst.mixer.update(dt)
        }
      }
    }

    // 4. Distant background passersby update
    passerInstances.forEach((item, idx) => {
      if (!item) return
      const { def, inst } = item
      const span = 56
      const raw = def.x + def.speed * sim.clock - sim.worldOffset * 0.85
      const x = ((((raw + span / 2) % span) + span) % span) - span / 2
      inst.root.position.set(x, 0, def.z)
      inst.root.rotation.y = def.speed > 0 ? Math.PI / 2 : def.speed < 0 ? -Math.PI / 2 : idx % 2 ? Math.PI / 2 : -Math.PI / 2
      const clip: ClipKey = def.act === 'sit' ? 'sit' : def.speed !== 0 ? 'walk' : def.mode === 'chat' ? 'talk' : 'idle'
      switchClip(inst, clip)
      inst.mixer.update(dt)
    })
  })

  return (
    <>
      <group ref={heroGroup} />
      <group ref={npcGroup} />
      <group ref={oldGroup} />
      <group ref={passerGroup} />
    </>
  )
}