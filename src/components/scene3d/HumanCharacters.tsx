import '@react-three/fiber'
import { type MutableRefObject, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { acquireUrbanTextures, type UrbanTextureSet } from './proceduralTextures'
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
  chest: THREE.Group
  head: THREE.Group
  lidL: THREE.Mesh
  lidR: THREE.Mesh
  lArm: THREE.Group
  lForeArm: THREE.Group
  rArm: THREE.Group
  rForeArm: THREE.Group
  lLeg: THREE.Group
  lShin: THREE.Group
  lFoot: THREE.Group
  rLeg: THREE.Group
  rShin: THREE.Group
  rFoot: THREE.Group
  skirt?: THREE.Group
  phoneMesh: THREE.Mesh
  baseHipY: number
  blinkOffset: number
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

// Lifelike sculpted human builder: matches Reference Photo 1 (Male) and Reference Photo 2 (Female) (#36, #38, #67, #71)
function buildProceduralHuman(profile: CharacterProfile, textures: UrbanTextureSet): CharacterInstance {
  const isHeroMale = profile.id === 'hero-m'
  const isHeroFemale = profile.id === 'hero-f'
  const wearsAbaya = isHeroFemale || Boolean(profile.hasHijab)

  const root = new THREE.Group()

  // Ground contact shadow right under feet (#2, #5)
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.68),
    new THREE.MeshBasicMaterial({ map: textures.contactShadowMap, transparent: true, opacity: 0.72, depthWrite: false })
  )
  shadowMesh.rotation.x = -Math.PI / 2
  shadowMesh.position.y = 0.014
  root.add(shadowMesh)

  const figure = new THREE.Group()
  root.add(figure)

  const skinMat = new THREE.MeshStandardMaterial({
    map: profile.g === 'm' ? textures.skinMaleMap : textures.skinFemaleMap,
    roughness: 0.64,
    metalness: 0.02,
  })
  const lipMat = new THREE.MeshStandardMaterial({
    color: profile.g === 'm' ? '#8b5448' : '#a86a62',
    roughness: 0.45,
  })
  const scleraMat = new THREE.MeshStandardMaterial({ color: '#f5f2ed', roughness: 0.25 })
  const irisMat = new THREE.MeshStandardMaterial({ color: '#241710', roughness: 0.12, metalness: 0.1 })
  const hairMat = new THREE.MeshStandardMaterial({ color: profile.hairTint ?? '#191412', roughness: 0.78 })

  const topMat = isHeroMale
    ? new THREE.MeshStandardMaterial({ map: textures.suitFabricMap, roughness: 0.74 })
    : isHeroFemale
      ? new THREE.MeshStandardMaterial({ color: '#0f4638', roughness: 0.78 })
      : new THREE.MeshStandardMaterial({ color: profile.jacketTint ?? '#3f7be0', roughness: 0.72 })

  const pantsMat = isHeroMale
    ? new THREE.MeshStandardMaterial({ map: textures.suitFabricMap, roughness: 0.74 })
    : new THREE.MeshStandardMaterial({ color: profile.g === 'f' ? '#242b38' : '#222834', roughness: 0.78 })

  const shoeMat = new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.35, metalness: 0.15 })

  const addPart = (
    parent: THREE.Object3D,
    geom: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    rot?: [number, number, number],
    scale?: [number, number, number]
  ) => {
    const m = new THREE.Mesh(geom, mat)
    m.position.set(...pos)
    if (rot) m.rotation.set(...rot)
    if (scale) m.scale.set(...scale)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }

  const baseHipY = 0.87
  const hips = new THREE.Group()
  hips.position.y = baseHipY
  figure.add(hips)

  addPart(hips, new THREE.CapsuleGeometry(0.112, 0.08, 6, 12), wearsAbaya ? topMat : pantsMat, [0, 0.02, 0], [0, 0, Math.PI / 2], [1, 1, 0.85])

  // Torso & breathing chest (#70)
  const torso = new THREE.Group()
  torso.position.y = 0.05
  hips.add(torso)

  const chest = new THREE.Group()
  torso.add(chest)

  const chestScaleX = profile.g === 'f' ? 0.92 : 1.06
  addPart(chest, new THREE.CapsuleGeometry(0.132, 0.29, 8, 16), topMat, [0, 0.24, 0], undefined, [chestScaleX, 1, 0.78])
  // Collarbone & natural shoulder slope
  addPart(chest, new THREE.CapsuleGeometry(0.055, profile.g === 'f' ? 0.18 : 0.24, 6, 12), topMat, [0, 0.40, 0], [0, 0, Math.PI / 2], [0.85, 1, 0.9])
  // Neck
  addPart(chest, new THREE.CylinderGeometry(0.044, 0.052, 0.11, 12), skinMat, [0, 0.47, 0.005])

  if (isHeroMale) {
    // Crisp white collared shirt V-front + silver-grey silk tie matching Photo 1
    const shirtMat = new THREE.MeshStandardMaterial({ color: '#f3f5f8', roughness: 0.55 })
    const tieMat = new THREE.MeshStandardMaterial({ map: textures.tieMap, roughness: 0.38, metalness: 0.12 })
    // White shirt triangle in jacket opening
    addPart(chest, new THREE.ConeGeometry(0.068, 0.22, 4), shirtMat, [0, 0.34, 0.095], [Math.PI, Math.PI / 4, 0], [1, 1, 0.32])
    // Shirt collar around neck
    addPart(chest, new THREE.TorusGeometry(0.052, 0.013, 6, 14), shirtMat, [0, 0.44, 0.005], [Math.PI / 2 - 0.18, 0, 0])
    // Tie knot & blade
    addPart(chest, new THREE.BoxGeometry(0.024, 0.025, 0.018), tieMat, [0, 0.415, 0.105])
    addPart(chest, new THREE.BoxGeometry(0.030, 0.175, 0.012), tieMat, [0, 0.315, 0.103])
    // Suit lapels
    addPart(chest, new THREE.BoxGeometry(0.032, 0.21, 0.018), topMat, [0.048, 0.33, 0.102], [0, 0, -0.26])
    addPart(chest, new THREE.BoxGeometry(0.032, 0.21, 0.018), topMat, [-0.048, 0.33, 0.102], [0, 0, 0.26])
  }

  // Sculpted Anatomical Head (#38, #67, #71)
  const head = new THREE.Group()
  head.position.y = 0.525
  torso.add(head)

  // Cranium + tapered jawline
  addPart(head, new THREE.SphereGeometry(0.098, 20, 16), skinMat, [0, 0.115, -0.005], undefined, [0.88, 1.06, 0.96])
  addPart(head, new THREE.SphereGeometry(0.074, 16, 12), skinMat, [0, 0.058, 0.018], undefined, [0.86, 0.95, 0.92]) // jaw/chin
  // Ears
  addPart(head, new THREE.SphereGeometry(0.018, 8, 8), skinMat, [0.084, 0.10, -0.005], undefined, [0.45, 1.1, 0.75])
  addPart(head, new THREE.SphereGeometry(0.018, 8, 8), skinMat, [-0.084, 0.10, -0.005], undefined, [0.45, 1.1, 0.75])
  // Sculpted nose bridge + tip
  addPart(head, new THREE.BoxGeometry(0.016, 0.036, 0.022), skinMat, [0, 0.102, 0.092], [-0.24, 0, 0])
  addPart(head, new THREE.SphereGeometry(0.012, 10, 8), skinMat, [0, 0.084, 0.098], undefined, [1.05, 0.85, 0.95])
  // Lips
  addPart(head, new THREE.CapsuleGeometry(0.007, 0.024, 4, 8), lipMat, [0, 0.058, 0.086], [0, 0, Math.PI / 2], [0.85, 1, 0.75])
  addPart(head, new THREE.CapsuleGeometry(0.0075, 0.022, 4, 8), lipMat, [0, 0.049, 0.084], [0, 0, Math.PI / 2], [0.9, 1, 0.75])
  // Eyebrows
  addPart(head, new THREE.BoxGeometry(0.030, 0.0055, 0.008), hairMat, [0.032, 0.138, 0.086], [0, 0, -0.09])
  addPart(head, new THREE.BoxGeometry(0.030, 0.0055, 0.008), hairMat, [-0.032, 0.138, 0.086], [0, 0, 0.09])

  // Realistic Eyes + Blinking Eyelids (#71)
  const makeEye = (ex: number) => {
    const eyeGrp = new THREE.Group()
    eyeGrp.position.set(ex, 0.118, 0.080)
    head.add(eyeGrp)
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 12, 10), scleraMat)
    sclera.scale.set(1.12, 0.88, 0.8)
    eyeGrp.add(sclera)
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 10, 10), irisMat)
    iris.position.set(0, 0, 0.0075)
    eyeGrp.add(iris)
    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(0.0148, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      skinMat
    )
    lid.scale.set(1.14, 0.94, 0.88)
    lid.rotation.x = -0.95
    eyeGrp.add(lid)
    return lid
  }
  const lidL = makeEye(0.031)
  const lidR = makeEye(-0.031)

  if (profile.g === 'm') {
    // Hair matching Photo 1: layered top, side tapers, soft natural bangs across forehead
    addPart(head, new THREE.SphereGeometry(0.103, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat, [0, 0.125, -0.01], [-0.28, 0, 0], [0.92, 1.05, 1.02])
    addPart(head, new THREE.CapsuleGeometry(0.025, 0.07, 6, 8), hairMat, [0.022, 0.172, 0.056], [0.35, 0.2, -0.8], [1, 1, 0.65])
    addPart(head, new THREE.CapsuleGeometry(0.022, 0.06, 6, 8), hairMat, [-0.024, 0.168, 0.058], [0.38, -0.2, 0.9], [1, 1, 0.65])

    if (isHeroMale) {
      // Neat mustache & light chin beard matching Photo 1
      addPart(head, new THREE.CapsuleGeometry(0.0048, 0.032, 4, 8), hairMat, [0, 0.069, 0.089], [0, 0, Math.PI / 2], [0.85, 1, 0.7])
      addPart(head, new THREE.SphereGeometry(0.032, 12, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), hairMat, [0, 0.036, 0.055], [0.3, 0, 0], [0.95, 0.75, 0.8])
    }
  } else if (isHeroFemale || profile.hasHijab) {
    // Modest Hijab matching Photo 2: black inner cap + mauve/dusty-pink draped scarf & layered chest folds
    const hijabColor = isHeroFemale ? '#cfa3ba' : (profile.jacketTint ?? '#6d55a8')
    const hijabMat = isHeroFemale
      ? new THREE.MeshStandardMaterial({ map: textures.hijabMap, roughness: 0.78 })
      : new THREE.MeshStandardMaterial({ color: hijabColor, roughness: 0.78 })
    const innerCapMat = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.85 })

    // Black inner cap peeking neatly across forehead
    addPart(head, new THREE.SphereGeometry(0.099, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), innerCapMat, [0, 0.132, 0.008], [-0.42, 0, 0], [0.90, 1.02, 0.98])
    // Draped hijab hood framing oval of face
    addPart(head, new THREE.SphereGeometry(0.112, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.72), hijabMat, [0, 0.122, -0.014], [-0.32, 0, 0], [0.95, 1.06, 1.02])
    // Neck & chin wrap
    addPart(head, new THREE.CylinderGeometry(0.072, 0.098, 0.11, 14), hijabMat, [0, 0.015, -0.005])
    // Cascading chest drape folds (attached to chest so it moves gracefully with torso)
    addPart(chest, new THREE.ConeGeometry(0.155, 0.28, 14), hijabMat, [0, 0.36, 0.04], [Math.PI, 0, 0], [1.05, 1, 0.72])
    addPart(chest, new THREE.TorusGeometry(0.095, 0.024, 8, 18, Math.PI * 1.1), hijabMat, [0, 0.44, 0.035], [1.2, 0, -Math.PI * 0.55])
  } else {
    // Non-hijab female NPC hair
    addPart(head, new THREE.SphereGeometry(0.105, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat, [0, 0.125, -0.012], [-0.25, 0, 0])
    addPart(head, new THREE.CapsuleGeometry(0.055, 0.14, 6, 10), hairMat, [0, 0.05, -0.088])
  }

  if (profile.hasCap) {
    const capMat = new THREE.MeshStandardMaterial({ color: '#2b55a8', roughness: 0.65 })
    addPart(head, new THREE.SphereGeometry(0.108, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), capMat, [0, 0.135, 0])
    addPart(head, new THREE.BoxGeometry(0.13, 0.015, 0.095), capMat, [0, 0.162, 0.092], [0.12, 0, 0])
  }

  // Arms & Sculpted Hands
  const shoulderX = profile.g === 'f' ? 0.158 : 0.185
  const makeArm = (side: 1 | -1) => {
    const upper = new THREE.Group()
    upper.position.set(side * shoulderX, 0.40, 0)
    chest.add(upper)
    addPart(upper, new THREE.CapsuleGeometry(0.039, 0.19, 6, 10), topMat, [0, -0.115, 0])

    const fore = new THREE.Group()
    fore.position.set(0, -0.24, 0)
    upper.add(fore)
    addPart(fore, new THREE.CapsuleGeometry(0.032, 0.17, 6, 10), wearsAbaya ? topMat : skinMat, [0, -0.105, 0])
    // Hand palm + thumb silhouette
    addPart(fore, new THREE.BoxGeometry(0.024, 0.068, 0.044), skinMat, [0, -0.225, 0.006])
    return { upper, fore }
  }

  const leftA = makeArm(1)
  const rightA = makeArm(-1)

  const phoneMesh = addPart(
    rightA.fore,
    new THREE.BoxGeometry(0.022, 0.092, 0.052),
    new THREE.MeshStandardMaterial({ color: '#1b202b', emissive: '#5886eb', emissiveIntensity: 0.48, roughness: 0.2 }),
    [0, -0.23, 0.032]
  )
  phoneMesh.visible = false

  // Legs with Knee & Ankle Foot-Roll Joints (#69)
  const makeLeg = (side: 1 | -1) => {
    const thigh = new THREE.Group()
    thigh.position.set(side * 0.085, -0.02, 0)
    hips.add(thigh)
    addPart(thigh, new THREE.CapsuleGeometry(0.053, 0.30, 6, 10), pantsMat, [0, -0.19, 0])

    const shin = new THREE.Group()
    shin.position.set(0, -0.40, 0)
    thigh.add(shin)
    addPart(shin, new THREE.CapsuleGeometry(0.042, 0.29, 6, 10), pantsMat, [0, -0.185, 0])

    const foot = new THREE.Group()
    foot.position.set(0, -0.39, 0)
    shin.add(foot)
    addPart(foot, new THREE.BoxGeometry(0.082, 0.052, 0.185), shoeMat, [0, -0.025, 0.045])
    return { thigh, shin, foot }
  }

  const leftL = makeLeg(1)
  const rightL = makeLeg(-1)

  // Forest-green Abaya skirt with twin vertical cream embroidered strips (Photo 2)
  let skirt: THREE.Group | undefined
  if (wearsAbaya) {
    skirt = new THREE.Group()
    skirt.position.y = 0.03
    hips.add(skirt)
    const skirtMat = isHeroFemale
      ? new THREE.MeshStandardMaterial({ map: textures.abayaFrontMap, roughness: 0.78 })
      : topMat
    const skirtMesh = addPart(
      skirt,
      new THREE.CylinderGeometry(0.132, 0.245, 0.79, 20),
      skirtMat,
      [0, -0.395, 0],
      [0, Math.PI, 0], // aligns u=0.5 (twin cream lace strips) straight to the front (+Z)
      [1.02, 1, 0.88]
    )
    void skirtMesh
  }

  figure.scale.setScalar(profile.heightMeters / 1.67)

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
      chest,
      head,
      lidL,
      lidR,
      lArm: leftA.upper,
      lForeArm: leftA.fore,
      rArm: rightA.upper,
      rForeArm: rightA.fore,
      lLeg: leftL.thigh,
      lShin: leftL.shin,
      lFoot: leftL.foot,
      rLeg: rightL.thigh,
      rShin: rightL.shin,
      rFoot: rightL.foot,
      skirt,
      phoneMesh,
      baseHipY,
      blinkOffset: (profile.id.charCodeAt(0) * 0.73) % 3.5,
    },
  }
}

// Biomechanical organic animation (#69, #70, #71): NO robotic stiffness!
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
  const {
    hips, torso, chest, head, lidL, lidR,
    lArm, lForeArm, rArm, rForeArm,
    lLeg, lShin, lFoot, rLeg, rShin, rFoot,
    skirt, phoneMesh, baseHipY, blinkOffset,
  } = rig

  const breath = Math.sin(opts.t * 2.1 + blinkOffset)
  hips.position.y = baseHipY + breath * 0.006
  hips.rotation.set(0, 0, 0)
  torso.rotation.set(0, 0, 0)
  chest.scale.set(1 + breath * 0.012, 1, 1 + breath * 0.018)
  head.rotation.set(breath * 0.015, Math.sin(opts.t * 0.65 + blinkOffset) * 0.04, 0)
  lArm.rotation.set(0, 0, 0.07)
  lForeArm.rotation.set(-0.14, 0, 0)
  rArm.rotation.set(0, 0, -0.07)
  rForeArm.rotation.set(-0.14, 0, 0)
  lLeg.rotation.set(0, 0, 0)
  lShin.rotation.set(0, 0, 0)
  lFoot.rotation.set(0, 0, 0)
  rLeg.rotation.set(0, 0, 0)
  rShin.rotation.set(0, 0, 0)
  rFoot.rotation.set(0, 0, 0)
  if (skirt) skirt.rotation.set(0, 0, 0)
  phoneMesh.visible = false

  // Natural eye blink every ~3.9 seconds (#71)
  const bp = (opts.t + blinkOffset) % 3.9
  const blink = bp < 0.14 ? Math.sin((bp / 0.14) * Math.PI) : 0
  const lidAngle = -0.95 + blink * 1.12
  lidL.rotation.x = lidAngle
  lidR.rotation.x = lidAngle

  if (opts.sit > 0.05) {
    hips.position.y = baseHipY - 0.36 * opts.sit
    lLeg.rotation.x = -1.45 * opts.sit
    rLeg.rotation.x = -1.45 * opts.sit
    lShin.rotation.x = 1.45 * opts.sit
    rShin.rotation.x = 1.45 * opts.sit
    lArm.rotation.x = -0.35 * opts.sit
    rArm.rotation.x = -0.35 * opts.sit
    if (skirt) skirt.rotation.x = -0.82 * opts.sit
  } else if (opts.walk > 0.03) {
    const phase = opts.t * 5.8
    const leftSwing = Math.sin(phase)
    const strideAmp = skirt ? 0.36 : 0.52

    // Hip weight shift, bob & pelvic yaw (#69)
    hips.position.y = baseHipY - 0.022 * opts.walk + Math.abs(Math.cos(phase)) * 0.03 * opts.walk
    hips.rotation.y = -leftSwing * 0.075 * opts.walk
    hips.rotation.z = leftSwing * 0.024 * opts.walk

    // Spine counter-rotation & natural forward lean
    torso.rotation.y = leftSwing * 0.105 * opts.walk
    torso.rotation.z = -leftSwing * 0.024 * opts.walk
    torso.rotation.x = 0.055 * opts.walk

    // Legs: forward swing (-X), knee flexion (+X), ankle heel-toe roll
    lLeg.rotation.x = -leftSwing * strideAmp * opts.walk
    rLeg.rotation.x = leftSwing * strideAmp * opts.walk
    lShin.rotation.x = Math.max(0.05, Math.sin(phase + 0.75) * (skirt ? 0.38 : 0.56)) * opts.walk
    rShin.rotation.x = Math.max(0.05, Math.sin(phase + Math.PI + 0.75) * (skirt ? 0.38 : 0.56)) * opts.walk
    lFoot.rotation.x = -Math.sin(phase + 0.35) * 0.26 * opts.walk
    rFoot.rotation.x = Math.sin(phase + 0.35) * 0.26 * opts.walk

    if (skirt) {
      skirt.rotation.x = Math.sin(phase) * 0.045 * opts.walk
      skirt.rotation.z = leftSwing * 0.02 * opts.walk
    }

    // Counter-swinging arms with relaxed elbow lag
    rArm.rotation.x = -leftSwing * 0.42 * opts.walk
    lArm.rotation.x = leftSwing * 0.42 * opts.walk
    rForeArm.rotation.x = (-0.20 - Math.max(0, leftSwing) * 0.26) * opts.walk
    lForeArm.rotation.x = (-0.20 - Math.max(0, -leftSwing) * 0.26) * opts.walk
  }

  if (opts.phone && opts.walk < 0.3 && opts.sit < 0.3) {
    phoneMesh.visible = true
    rArm.rotation.x = -0.62
    rForeArm.rotation.x = -1.2
    head.rotation.x = 0.24
  }

  if (opts.bow > 0.02) {
    torso.rotation.x += opts.bow * 0.14
    head.rotation.x += opts.bow * 0.26
    rArm.rotation.x = -0.55 * opts.bow
    rArm.rotation.z = 0.42 * opts.bow
    rForeArm.rotation.x = -1.12 * opts.bow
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
      rArm.rotation.z = -1.85 * opts.wave
      rArm.rotation.x = -0.25 * opts.wave
      rForeArm.rotation.z = (-0.38 + Math.sin(opts.t * 8.5) * 0.34) * opts.wave
    }
    if (opts.talk) {
      head.rotation.x += Math.sin(opts.t * 6.2) * 0.055
      head.rotation.y += Math.sin(opts.t * 2.8) * 0.05
      lArm.rotation.x -= 0.28 + Math.sin(opts.t * 4.2) * 0.14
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
  const textures = useMemo(() => acquireUrbanTextures(), [])
  useEffect(() => () => textures.dispose(), [textures])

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
    return asset ? buildCharacterInstance(asset, profile) : buildProceduralHuman(profile, textures)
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
  }, [meGender, assets, textures])

  const passerInstances = useMemo(() => {
    return PASSER_DEFS.map((p) => ({ def: p, inst: buildForProfile(p.profile) }))
  }, [assets, textures])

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

    // 1. Hero
    const hInst = heroInstRef.current
    if (hInst && heroGroup.current) {
      heroGroup.current.position.set(sim.heroX, 0, -0.65)
      heroGroup.current.rotation.y = Math.PI / 2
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

    // 2. Current NPC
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
          npcGroup.current.rotation.y = -Math.PI / 2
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

    // 3. Departing NPC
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

    // 4. Background passersby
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