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

interface ProceduralRig {
  hips: THREE.Group
  torso: THREE.Group
  head: THREE.Group
  lArm: THREE.Group
  lForeArm: THREE.Group
  rArm: THREE.Group
  rForeArm: THREE.Group
  lLeg: THREE.Group
  lShin: THREE.Group
  rLeg: THREE.Group
  rShin: THREE.Group
  phoneMesh: THREE.Mesh
  baseHipY: number
}

interface CharacterInstance {
  root: THREE.Group
  mixer: THREE.AnimationMixer | null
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
  procedural?: ProceduralRig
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

// Built-in articulated 3D human fallback so animations work immediately even before .glb models are uploaded
function buildProceduralHuman(profile: CharacterProfile): CharacterInstance {
  const root = new THREE.Group()
  const figure = new THREE.Group()
  root.add(figure)

  const skinMat = new THREE.MeshStandardMaterial({ color: '#d69c75', roughness: 0.72 })
  const jacketMat = new THREE.MeshStandardMaterial({ color: profile.jacketTint ?? '#3f7be0', roughness: 0.68 })
  const pantsMat = new THREE.MeshStandardMaterial({ color: profile.g === 'f' ? '#2c3549' : '#232a38', roughness: 0.78 })
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.55 })
  const hairMat = new THREE.MeshStandardMaterial({ color: profile.hairTint ?? '#1e1916', roughness: 0.85 })
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.3 })

  const addMesh = (parent: THREE.Object3D, geom: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number], rot?: [number, number, number]) => {
    const m = new THREE.Mesh(geom, mat)
    m.position.set(...pos)
    if (rot) m.rotation.set(...rot)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }

  const baseHipY = 0.86
  const hips = new THREE.Group()
  hips.position.y = baseHipY
  figure.add(hips)

  // Pelvis
  addMesh(hips, new THREE.CapsuleGeometry(0.115, 0.08, 6, 12), pantsMat, [0, 0.02, 0], [0, 0, Math.PI / 2])

  // Torso
  const torso = new THREE.Group()
  torso.position.y = 0.06
  hips.add(torso)
  const chestW = profile.g === 'f' ? 0.125 : 0.145
  addMesh(torso, new THREE.CapsuleGeometry(chestW, 0.30, 8, 14), jacketMat, [0, 0.24, 0])
  addMesh(torso, new THREE.CapsuleGeometry(0.042, 0.06, 6, 10), skinMat, [0, 0.48, 0]) // neck

  // Head
  const head = new THREE.Group()
  head.position.y = 0.51
  torso.add(head)
  addMesh(head, new THREE.SphereGeometry(0.105, 16, 14), skinMat, [0, 0.10, 0])
  addMesh(head, new THREE.SphereGeometry(0.012, 8, 8), eyeMat, [0.036, 0.11, 0.095])
  addMesh(head, new THREE.SphereGeometry(0.012, 8, 8), eyeMat, [-0.036, 0.11, 0.095])

  if (profile.hasHijab) {
    const hijabMat = new THREE.MeshStandardMaterial({ color: profile.jacketTint ?? '#6d55a8', roughness: 0.78 })
    addMesh(head, new THREE.SphereGeometry(0.114, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.72), hijabMat, [0, 0.105, -0.012], [-0.2, 0, 0])
    addMesh(head, new THREE.CylinderGeometry(0.09, 0.125, 0.14, 12), hijabMat, [0, 0.0, -0.01])
  } else {
    addMesh(head, new THREE.SphereGeometry(0.11, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat, [0, 0.11, -0.012], [-0.25, 0, 0])
    if (profile.g === 'f') {
      addMesh(head, new THREE.CapsuleGeometry(0.055, 0.12, 6, 10), hairMat, [0, 0.05, -0.085])
    }
    if (profile.hasCap) {
      const capMat = new THREE.MeshStandardMaterial({ color: '#2b55a8', roughness: 0.65 })
      addMesh(head, new THREE.SphereGeometry(0.114, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), capMat, [0, 0.125, 0])
      addMesh(head, new THREE.BoxGeometry(0.14, 0.016, 0.10), capMat, [0, 0.155, 0.095], [0.12, 0, 0])
    }
  }

  // Arms (left = +X, right = -X when facing +Z)
  const shoulderX = profile.g === 'f' ? 0.17 : 0.195
  const makeArm = (side: 1 | -1) => {
    const upper = new THREE.Group()
    upper.position.set(side * shoulderX, 0.41, 0)
    torso.add(upper)
    addMesh(upper, new THREE.CapsuleGeometry(0.042, 0.20, 6, 10), jacketMat, [0, -0.12, 0])

    const fore = new THREE.Group()
    fore.position.set(0, -0.25, 0)
    upper.add(fore)
    addMesh(fore, new THREE.CapsuleGeometry(0.034, 0.18, 6, 10), skinMat, [0, -0.11, 0])
    addMesh(fore, new THREE.SphereGeometry(0.036, 10, 10), skinMat, [0, -0.23, 0])
    return { upper, fore }
  }

  const leftA = makeArm(1)
  const rightA = makeArm(-1)

  const phoneMesh = addMesh(
    rightA.fore,
    new THREE.BoxGeometry(0.025, 0.095, 0.055),
    new THREE.MeshStandardMaterial({ color: '#1b202b', emissive: '#4d7ce8', emissiveIntensity: 0.45, roughness: 0.25 }),
    [0, -0.23, 0.035]
  )
  phoneMesh.visible = false

  // Legs
  const makeLeg = (side: 1 | -1) => {
    const thigh = new THREE.Group()
    thigh.position.set(side * 0.09, -0.02, 0)
    hips.add(thigh)
    addMesh(thigh, new THREE.CapsuleGeometry(0.056, 0.30, 6, 10), pantsMat, [0, -0.19, 0])

    const shin = new THREE.Group()
    shin.position.set(0, -0.40, 0)
    thigh.add(shin)
    addMesh(shin, new THREE.CapsuleGeometry(0.045, 0.30, 6, 10), pantsMat, [0, -0.19, 0])
    addMesh(shin, new THREE.BoxGeometry(0.09, 0.06, 0.18), shoeMat, [0, -0.40, 0.04])
    return { thigh, shin }
  }

  const leftL = makeLeg(1)
  const rightL = makeLeg(-1)

  figure.scale.setScalar(profile.heightMeters / 1.66)

  return {
    root,
    mixer: null,
    actions: {},
    currentClip: null,
    bones: { head: null, neck: null, spine: null, rArm: null, rForeArm: null, lArm: null, lForeArm: null },
    basePose: {},
    procedural: {
      hips,
      torso,
      head,
      lArm: leftA.upper,
      lForeArm: leftA.fore,
      rArm: rightA.upper,
      rForeArm: rightA.fore,
      lLeg: leftL.thigh,
      lShin: leftL.shin,
      rLeg: rightL.thigh,
      rShin: rightL.shin,
      phoneMesh,
      baseHipY,
    },
  }
}

function animateProceduralRig(
  rig: ProceduralRig,
  opts: {
    walk: number
    sit: number
    phone: boolean
    bow: number
    hug: number
    nod: number
    shake: number
    wave: number
    talk: boolean
    t: number
  }
) {
  const { hips, torso, head, lArm, lForeArm, rArm, rForeArm, lLeg, lShin, rLeg, rShin, phoneMesh, baseHipY } = rig

  // Reset base pose each frame
  hips.position.y = baseHipY + Math.sin(opts.t * 2.2) * 0.008
  torso.rotation.set(0, 0, 0)
  head.rotation.set(0, 0, 0)
  lArm.rotation.set(0, 0, 0.08)
  lForeArm.rotation.set(-0.12, 0, 0)
  rArm.rotation.set(0, 0, -0.08)
  rForeArm.rotation.set(-0.12, 0, 0)
  lLeg.rotation.set(0, 0, 0)
  lShin.rotation.set(0, 0, 0)
  rLeg.rotation.set(0, 0, 0)
  rShin.rotation.set(0, 0, 0)
  phoneMesh.visible = false

  if (opts.sit > 0.05) {
    hips.position.y = baseHipY - 0.36 * opts.sit
    lLeg.rotation.x = -1.45 * opts.sit
    rLeg.rotation.x = -1.45 * opts.sit
    lShin.rotation.x = 1.45 * opts.sit
    rShin.rotation.x = 1.45 * opts.sit
    lArm.rotation.x = -0.35 * opts.sit
    rArm.rotation.x = -0.35 * opts.sit
  } else if (opts.walk > 0.03) {
    const stride = opts.t * 6.4
    const swing = Math.sin(stride) * 0.56 * opts.walk
    lLeg.rotation.x = swing
    rLeg.rotation.x = -swing
    lShin.rotation.x = Math.max(0, -Math.sin(stride) * 0.65) * opts.walk
    rShin.rotation.x = Math.max(0, Math.sin(stride) * 0.65) * opts.walk
    lArm.rotation.x = -swing * 0.72
    rArm.rotation.x = swing * 0.72
    lForeArm.rotation.x = -0.25 * opts.walk
    rForeArm.rotation.x = -0.25 * opts.walk
    hips.position.y = baseHipY + Math.abs(Math.sin(stride)) * 0.032 * opts.walk
    torso.rotation.x = 0.05 * opts.walk
  }

  if (opts.phone && opts.walk < 0.3 && opts.sit < 0.3) {
    phoneMesh.visible = true
    rArm.rotation.x = -0.62
    rForeArm.rotation.x = -1.2
    head.rotation.x = 0.24
  }

  if (opts.bow > 0.02) {
    torso.rotation.x += opts.bow * 0.14
    head.rotation.x += opts.bow * 0.28
    rArm.rotation.x = -0.55 * opts.bow
    rArm.rotation.z = 0.42 * opts.bow
    rForeArm.rotation.x = -1.1 * opts.bow
  } else if (opts.hug > 0.02) {
    torso.rotation.x += opts.hug * 0.16
    lArm.rotation.x = -1.05 * opts.hug
    lArm.rotation.z = -0.18 * opts.hug
    lForeArm.rotation.x = -0.75 * opts.hug
    rArm.rotation.x = -1.05 * opts.hug
    rArm.rotation.z = 0.18 * opts.hug
    rForeArm.rotation.x = -0.75 * opts.hug
  } else {
    if (opts.wave > 0.04) {
      rArm.rotation.z = -1.9 * opts.wave
      rArm.rotation.x = -0.25 * opts.wave
      rForeArm.rotation.z = (-0.4 + Math.sin(opts.t * 9) * 0.35) * opts.wave
    }
    if (opts.talk) {
      head.rotation.x += Math.sin(opts.t * 6.5) * 0.06
      lArm.rotation.x -= 0.3 + Math.sin(opts.t * 4.5) * 0.15
      lForeArm.rotation.x -= 0.55
    }
  }

  if (Math.abs(opts.nod) > 0.02) head.rotation.x += opts.nod * 0.18
  if (Math.abs(opts.shake) > 0.02) head.rotation.y += opts.shake * 0.28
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
      for (const [k, v] of results) {
        if (v) loaded[k] = v
      }
      // Procedural 3D humans run automatically if GLBs aren't uploaded yet, so keep the scene clean
      onMissingModels([])
      setAssets(loaded)
    })

    return () => {
      dead = true
      draco.dispose()
    }
  }, [onMissingModels])

  const buildForProfile = (profile: CharacterProfile): CharacterInstance => {
    const asset =
      assets[profile.modelKey] ??
      assets[profile.g === 'm' ? 'hero-male' : 'hero-female'] ??
      null
    return asset ? buildCharacterInstance(asset, profile) : buildProceduralHuman(profile)
  }

  const assetCount = Object.keys(assets).length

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
    const inst = buildForProfile(prof)
    grp.add(inst.root)
    heroInstRef.current = inst
    return () => {
      inst.mixer?.stopAllAction()
      grp.clear()
    }
  }, [meGender, assets])

  // Build background passersby instances
  const passerInstances = useMemo(() => {
    return PASSER_DEFS.map((p) => ({ def: p, inst: buildForProfile(p.profile) }))
  }, [assets])

  useEffect(() => {
    const grp = passerGroup.current
    if (!grp) return
    grp.clear()
    passerInstances.forEach((p) => {
      p.inst.root.scale.setScalar(p.def.scale)
      grp.add(p.inst.root)
    })
    return () => {
      passerInstances.forEach((p) => p.inst.mixer?.stopAllAction())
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
      if (hInst.procedural) {
        animateProceduralRig(hInst.procedural, {
          walk: sim.walk,
          sit: 0,
          phone: false,
          bow: sim.bow,
          hug: sim.hug,
          nod: sim.nod,
          shake: 0,
          wave: sim.wave,
          talk: sim.heroTalk,
          t: sim.clock,
        })
      } else if (hInst.mixer) {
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
    }

    // 2. Current NPC swap & update
    if (npcGroup.current) {
      const key = `${sim.npcIndex}-${sim.npcProfile.id}-${assetCount}`
      if (npcKeyRef.current !== key) {
        npcKeyRef.current = key
        npcInstRef.current?.mixer?.stopAllAction()
        npcGroup.current.clear()
        const inst = buildForProfile(sim.npcProfile)
        npcGroup.current.add(inst.root)
        npcInstRef.current = inst
      }
      const nInst = npcInstRef.current
      if (nInst) {
        const visible = sim.step !== 'idle'
        npcGroup.current.visible = visible
        if (visible) {
          npcGroup.current.position.set(sim.npcX, 0, -0.65)
          npcGroup.current.rotation.y = -Math.PI / 2 // facing hero (-X)
          if (nInst.procedural) {
            animateProceduralRig(nInst.procedural, {
              walk: sim.npcWalk,
              sit: sim.npcSit,
              phone: sim.npcBusy > 0.4 && sim.npcAct === 'phone',
              bow: sim.bow,
              hug: sim.hug,
              nod: sim.nod,
              shake: sim.shake,
              wave: 0,
              talk: sim.npcTalk,
              t: sim.clock,
            })
          } else if (nInst.mixer) {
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
    }

    // 3. Departing NPC update
    if (oldGroup.current) {
      const showOld = sim.step !== 'idle' && sim.oldX > -12
      oldGroup.current.visible = showOld
      if (showOld) {
        const oKey = `${sim.oldIndex}-${sim.oldProfile.id}-${assetCount}`
        if (oldKeyRef.current !== oKey) {
          oldKeyRef.current = oKey
          oldInstRef.current?.mixer?.stopAllAction()
          oldGroup.current.clear()
          const inst = buildForProfile(sim.oldProfile)
          oldGroup.current.add(inst.root)
          oldInstRef.current = inst
        }
        const oInst = oldInstRef.current
        if (oInst) {
          oldGroup.current.position.set(sim.oldX, 0, -0.65 - sim.oldDeep * 0.8)
          oldGroup.current.rotation.y = -Math.PI / 2
          if (oInst.procedural) {
            animateProceduralRig(oInst.procedural, {
              walk: sim.oldWalk,
              sit: sim.oldSit,
              phone: false,
              bow: 0,
              hug: 0,
              nod: 0,
              shake: 0,
              wave: 0,
              talk: false,
              t: sim.clock,
            })
          } else if (oInst.mixer) {
            switchClip(oInst, sim.oldSit > 0.5 ? 'sit' : sim.oldWalk > 0.2 ? 'walk' : 'idle')
            oInst.mixer.update(dt)
          }
        }
      }
    }

    // 4. Distant background passersby update
    passerInstances.forEach((item, idx) => {
      const { def, inst } = item
      const span = 56
      const raw = def.x + def.speed * sim.clock - sim.worldOffset * 0.85
      const x = ((((raw + span / 2) % span) + span) % span) - span / 2
      inst.root.position.set(x, 0, def.z)
      inst.root.rotation.y = def.speed > 0 ? Math.PI / 2 : def.speed < 0 ? -Math.PI / 2 : idx % 2 ? Math.PI / 2 : -Math.PI / 2
      if (inst.procedural) {
        animateProceduralRig(inst.procedural, {
          walk: def.speed !== 0 ? 0.9 : 0,
          sit: def.act === 'sit' ? 1 : 0,
          phone: def.act === 'phone',
          bow: 0,
          hug: 0,
          nod: 0,
          shake: 0,
          wave: 0,
          talk: def.mode === 'chat',
          t: sim.clock + idx * 0.9,
        })
      } else if (inst.mixer) {
        const clip: ClipKey = def.act === 'sit' ? 'sit' : def.speed !== 0 ? 'walk' : def.mode === 'chat' ? 'talk' : 'idle'
        switchClip(inst, clip)
        inst.mixer.update(dt)
      }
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