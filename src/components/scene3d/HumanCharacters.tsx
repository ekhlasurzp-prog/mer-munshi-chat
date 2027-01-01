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

function buildSculptedTorsoGeo(isFemale: boolean): THREE.LatheGeometry {
  const pts = isFemale
    ? [
        new THREE.Vector2(0.01, 0.0),
        new THREE.Vector2(0.118, 0.02),
        new THREE.Vector2(0.104, 0.14),
        new THREE.Vector2(0.128, 0.28),
        new THREE.Vector2(0.132, 0.39),
        new THREE.Vector2(0.056, 0.45),
        new THREE.Vector2(0.01, 0.46),
      ]
    : [
        new THREE.Vector2(0.01, 0.0),
        new THREE.Vector2(0.125, 0.02),
        new THREE.Vector2(0.122, 0.14),
        new THREE.Vector2(0.148, 0.29),
        new THREE.Vector2(0.158, 0.40),
        new THREE.Vector2(0.065, 0.46),
        new THREE.Vector2(0.01, 0.47),
      ]
  return new THREE.LatheGeometry(pts, 20)
}

function buildProceduralHuman(profile: CharacterProfile, textures: UrbanTextureSet): CharacterInstance {
  const isHeroMale = profile.id === 'hero-m'
  const isHeroFemale = profile.id === 'hero-f'
  const wearsAbaya = isHeroFemale || Boolean(profile.hasHijab)

  const root = new THREE.Group()

  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.72),
    new THREE.MeshBasicMaterial({ map: textures.contactShadowMap, transparent: true, opacity: 0.72, depthWrite: false })
  )
  shadowMesh.rotation.x = -Math.PI / 2
  shadowMesh.position.y = 0.014
  root.add(shadowMesh)

  const figure = new THREE.Group()
  root.add(figure)

  const skinMat = new THREE.MeshStandardMaterial({
    map: profile.g === 'm' ? textures.skinMaleMap : textures.skinFemaleMap,
    roughness: 0.62,
    metalness: 0.02,
  })
  const faceMat = new THREE.MeshStandardMaterial({
    map: profile.g === 'm' ? textures.faceMaleMap : textures.faceFemaleMap,
    roughness: 0.58,
    metalness: 0.02,
  })
  const scleraMat = new THREE.MeshStandardMaterial({ color: '#f7f4ef', roughness: 0.2 })
  const irisMat = new THREE.MeshStandardMaterial({ color: '#22150e', roughness: 0.1, metalness: 0.12 })
  const hairMat = new THREE.MeshStandardMaterial({ color: profile.hairTint ?? '#191412', roughness: 0.76 })

  const topMat = isHeroMale
    ? new THREE.MeshStandardMaterial({ map: textures.suitFabricMap, roughness: 0.72 })
    : isHeroFemale
      ? new THREE.MeshStandardMaterial({ color: '#0f4638', roughness: 0.78 })
      : new THREE.MeshStandardMaterial({ color: profile.jacketTint ?? '#3f7be0', roughness: 0.72 })

  const pantsMat = isHeroMale
    ? new THREE.MeshStandardMaterial({ map: textures.suitFabricMap, roughness: 0.72 })
    : new THREE.MeshStandardMaterial({ color: profile.g === 'f' ? '#242b38' : '#222834', roughness: 0.78 })

  const shoeMat = new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.32, metalness: 0.18 })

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

  // Seamless pelvis mesh
  addPart(hips, new THREE.SphereGeometry(0.125, 16, 12), wearsAbaya ? topMat : pantsMat, [0, 0.02, 0], undefined, [1.06, 0.88, 0.82])

  // Sculpted Torso (LatheGeometry)
  const torso = new THREE.Group()
  torso.position.y = 0.04
  hips.add(torso)

  const chest = new THREE.Group()
  torso.add(chest)
  addPart(chest, buildSculptedTorsoGeo(profile.g === 'f'), topMat, [0, 0, 0], undefined, [1.0, 1.0, 0.74])
  // Neck smoothly joining torso and head
  addPart(chest, new THREE.CylinderGeometry(0.047, 0.056, 0.13, 14), skinMat, [0, 0.48, 0.005])

  if (isHeroMale) {
    // Photo 1: Crisp white collared shirt + silver-grey silk tie + jacket lapels
    const shirtMat = new THREE.MeshStandardMaterial({ color: '#f3f5f8', roughness: 0.5 })
    const tieMat = new THREE.MeshStandardMaterial({ map: textures.tieMap, roughness: 0.36, metalness: 0.14 })
    addPart(chest, new THREE.ConeGeometry(0.072, 0.24, 4), shirtMat, [0, 0.345, 0.102], [Math.PI, Math.PI / 4, 0], [1, 1, 0.32])
    addPart(chest, new THREE.TorusGeometry(0.055, 0.015, 6, 16), shirtMat, [0, 0.445, 0.006], [Math.PI / 2 - 0.18, 0, 0])
    addPart(chest, new THREE.BoxGeometry(0.026, 0.028, 0.020), tieMat, [0, 0.415, 0.112])
    addPart(chest, new THREE.BoxGeometry(0.034, 0.185, 0.014), tieMat, [0, 0.312, 0.110])
    addPart(chest, new THREE.BoxGeometry(0.034, 0.22, 0.020), topMat, [0.052, 0.335, 0.108], [0, 0, -0.25])
    addPart(chest, new THREE.BoxGeometry(0.034, 0.22, 0.020), topMat, [-0.052, 0.335, 0.108], [0, 0, 0.25])
  }

  // Sculpted Head with Painted Portrait Map + 3D Eyes & Nose
  const head = new THREE.Group()
  head.position.y = 0.53
  torso.add(head)

  // Head sphere rotated -PI/2 so canvas u=0.5 aligns dead center to +Z
  addPart(head, new THREE.SphereGeometry(0.108, 26, 22), faceMat, [0, 0.112, 0], [0, -Math.PI / 2, 0], [0.96, 1.08, 0.90])
  // Jawline taper
  addPart(head, new THREE.SphereGeometry(0.075, 16, 12), skinMat, [0, 0.052, 0.015], undefined, [0.88, 0.85, 0.88])
  // Ears
  addPart(head, new THREE.SphereGeometry(0.019, 8, 8), skinMat, [0.092, 0.104, -0.005], undefined, [0.45, 1.15, 0.78])
  addPart(head, new THREE.SphereGeometry(0.019, 8, 8), skinMat, [-0.092, 0.104, -0.005], undefined, [0.45, 1.15, 0.78])
  // 3D Nose bridge & tip
  addPart(head, new THREE.BoxGeometry(0.016, 0.038, 0.022), skinMat, [0, 0.104, 0.094], [-0.22, 0, 0])
  addPart(head, new THREE.SphereGeometry(0.012, 10, 8), skinMat, [0, 0.085, 0.101], undefined, [1.05, 0.85, 0.95])

  // 3D Blinking Eyes
  const makeEye = (ex: number) => {
    const eyeGrp = new THREE.Group()
    eyeGrp.position.set(ex, 0.116, 0.084)
    head.add(eyeGrp)
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), scleraMat)
    sclera.scale.set(1.12, 0.85, 0.78)
    eyeGrp.add(sclera)
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 10), irisMat)
    iris.position.set(0, 0, 0.0075)
    eyeGrp.add(iris)
    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(0.0154, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      skinMat
    )
    lid.scale.set(1.14, 0.94, 0.88)
    lid.rotation.x = -0.95
    eyeGrp.add(lid)
    return lid
  }
  const lidL = makeEye(0.034)
  const lidR = makeEye(-0.034)

  if (profile.g === 'm') {
    // Photo 1: Thick dark hair with side-swept textured fringe
    addPart(head, new THREE.SphereGeometry(0.112, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat, [0, 0.128, -0.01], [-0.28, 0, 0], [0.94, 1.07, 1.02])
    addPart(head, new THREE.CapsuleGeometry(0.026, 0.075, 6, 8), hairMat, [0.024, 0.175, 0.062], [0.35, 0.2, -0.8], [1, 1, 0.65])
    addPart(head, new THREE.CapsuleGeometry(0.023, 0.065, 6, 8), hairMat, [-0.026, 0.170, 0.064], [0.38, -0.2, 0.9], [1, 1, 0.65])
  } else if (isHeroFemale || profile.hasHijab) {
    // Photo 2: Black inner cap + mauve draped hijab & layered chest folds
    const hijabColor = isHeroFemale ? '#cfa3ba' : (profile.jacketTint ?? '#6d55a8')
    const hijabMat = isHeroFemale
      ? new THREE.MeshStandardMaterial({ map: textures.hijabMap, roughness: 0.78 })
      : new THREE.MeshStandardMaterial({ color: hijabColor, roughness: 0.78 })
    const innerCapMat = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.85 })

    addPart(head, new THREE.SphereGeometry(0.107, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), innerCapMat, [0, 0.136, 0.008], [-0.42, 0, 0], [0.92, 1.02, 0.98])
    addPart(head, new THREE.SphereGeometry(0.120, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.72), hijabMat, [0, 0.126, -0.015], [-0.32, 0, 0], [0.96, 1.08, 1.03])
    addPart(head, new THREE.CylinderGeometry(0.075, 0.102, 0.12, 14), hijabMat, [0, 0.012, -0.005])
    addPart(chest, new THREE.ConeGeometry(0.165, 0.30, 16), hijabMat, [0, 0.35, 0.042], [Math.PI, 0, 0], [1.06, 1, 0.74])
    addPart(chest, new THREE.TorusGeometry(0.102, 0.025, 8, 18, Math.PI * 1.15), hijabMat, [0, 0.435, 0.036], [1.2, 0, -Math.PI * 0.56])
  } else {
    addPart(head, new THREE.SphereGeometry(0.112, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat, [0, 0.126, -0.012], [-0.25, 0, 0])
    addPart(head, new THREE.CapsuleGeometry(0.056, 0.15, 6, 10), hairMat, [0, 0.048, -0.09])
  }

  if (profile.hasCap) {
    const capMat = new THREE.MeshStandardMaterial({ color: '#2b55a8', roughness: 0.65 })
    addPart(head, new THREE.SphereGeometry(0.114, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), capMat, [0, 0.138, 0])
    addPart(head, new THREE.BoxGeometry(0.135, 0.015, 0.10), capMat, [0, 0.165, 0.095], [0.12, 0, 0])
  }

  // Fuller Seamless Arms with Spherical Joints (ZERO stick-figure gaps!)
  const shoulderX = profile.g === 'f' ? 0.155 : 0.185
  const makeArm = (side: 1 | -1) => {
    const upper = new THREE.Group()
    upper.position.set(side * shoulderX, 0.40, 0)
    chest.add(upper)
    // Shoulder cap
    addPart(upper, new THREE.SphereGeometry(0.056, 12, 10), topMat, [0, 0, 0])
    // Upper arm sleeve
    addPart(upper, new THREE.CylinderGeometry(0.054, 0.046, 0.25, 12), topMat, [0, -0.125, 0])

    const fore = new THREE.Group()
    fore.position.set(0, -0.25, 0)
    upper.add(fore)
    // Elbow sphere
    addPart(fore, new THREE.SphereGeometry(0.045, 10, 10), wearsAbaya || isHeroMale ? topMat : skinMat, [0, 0, 0])
    // Forearm
    addPart(
      fore,
      new THREE.CylinderGeometry(wearsAbaya ? 0.045 : 0.043, wearsAbaya ? 0.052 : 0.034, 0.22, 12),
      wearsAbaya || isHeroMale ? topMat : skinMat,
      [0, -0.11, 0]
    )
    if (isHeroMale) {
      // Crisp white shirt cuff peek
      addPart(fore, new THREE.CylinderGeometry(0.035, 0.034, 0.026, 10), new THREE.MeshStandardMaterial({ color: '#f3f5f8', roughness: 0.5 }), [0, -0.222, 0])
    }
    // Sculpted Hand (palm + fingers + thumb)
    addPart(fore, new THREE.BoxGeometry(0.028, 0.072, 0.048), skinMat, [0, -0.255, 0.008])
    addPart(fore, new THREE.BoxGeometry(0.020, 0.036, 0.022), skinMat, [0, -0.235, 0.032], [0.4, 0, 0])
    return { upper, fore }
  }

  const leftA = makeArm(1)
  const rightA = makeArm(-1)

  const phoneMesh = addPart(
    rightA.fore,
    new THREE.BoxGeometry(0.022, 0.092, 0.052),
    new THREE.MeshStandardMaterial({ color: '#1b202b', emissive: '#5886eb', emissiveIntensity: 0.48, roughness: 0.2 }),
    [0, -0.255, 0.038]
  )
  phoneMesh.visible = false

  // Legs with Full Joints — if wearing Abaya, hide upper legs so NOTHING pokes through skirt!
  const makeLeg = (side: 1 | -1) => {
    const thigh = new THREE.Group()
    thigh.position.set(side * 0.085, -0.01, 0)
    hips.add(thigh)
    if (!wearsAbaya) {
      addPart(thigh, new THREE.SphereGeometry(0.074, 12, 10), pantsMat, [0, 0, 0])
      addPart(thigh, new THREE.CylinderGeometry(0.074, 0.058, 0.41, 12), pantsMat, [0, -0.205, 0])
    }

    const shin = new THREE.Group()
    shin.position.set(0, -0.41, 0)
    thigh.add(shin)
    if (!wearsAbaya) {
      addPart(shin, new THREE.SphereGeometry(0.057, 10, 10), pantsMat, [0, 0, 0])
      addPart(shin, new THREE.CylinderGeometry(0.056, 0.042, 0.40, 12), pantsMat, [0, -0.20, 0])
    } else {
      // Only modest ankle beneath abaya hem
      addPart(shin, new THREE.CylinderGeometry(0.036, 0.032, 0.14, 10), pantsMat, [0, -0.33, 0])
    }

    const foot = new THREE.Group()
    foot.position.set(0, -0.40, 0)
    shin.add(foot)
    addPart(foot, new THREE.SphereGeometry(0.038, 10, 8), shoeMat, [0, -0.015, 0.005])
    addPart(foot, new THREE.BoxGeometry(0.088, 0.052, 0.195), shoeMat, [0, -0.028, 0.055])
    return { thigh, shin, foot }
  }

  const leftL = makeLeg(1)
  const rightL = makeLeg(-1)

  // Flowing Forest-Green Abaya Skirt with twin cream embroidered strips (Photo 2)
  let skirt: THREE.Group | undefined
  if (wearsAbaya) {
    skirt = new THREE.Group()
    skirt.position.y = 0.03
    hips.add(skirt)
    const skirtMat = isHeroFemale
      ? new THREE.MeshStandardMaterial({ map: textures.abayaFrontMap, roughness: 0.78 })
      : topMat
    addPart(
      skirt,
      new THREE.CylinderGeometry(0.132, 0.255, 0.79, 24),
      skirtMat,
      [0, -0.395, 0],
      [0, Math.PI, 0],
      [1.04, 1, 0.88]
    )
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
  hips.position.y = baseHipY + breath * 0.005
  hips.rotation.set(0, 0, 0)
  torso.rotation.set(0, 0, 0)
  chest.scale.set(1 + breath * 0.012, 1, 1 + breath * 0.018)
  head.rotation.set(breath * 0.014, Math.sin(opts.t * 0.65 + blinkOffset) * 0.06, 0)
  lArm.rotation.set(0, 0, 0.09)
  lForeArm.rotation.set(-0.15, 0, 0)
  rArm.rotation.set(0, 0, -0.09)
  rForeArm.rotation.set(-0.15, 0, 0)
  lLeg.rotation.set(0, 0, 0)
  lShin.rotation.set(0, 0, 0)
  lFoot.rotation.set(0, 0, 0)
  rLeg.rotation.set(0, 0, 0)
  rShin.rotation.set(0, 0, 0)
  rFoot.rotation.set(0, 0, 0)
  if (skirt) skirt.rotation.set(0, 0, 0)
  phoneMesh.visible = false

  // Blinking eyes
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
    const phase = opts.t * 5.6
    const leftSwing = Math.sin(phase)
    const strideAmp = skirt ? 0.28 : 0.48

    hips.position.y = baseHipY - 0.018 * opts.walk + Math.abs(Math.cos(phase)) * 0.024 * opts.walk
    hips.rotation.y = -leftSwing * 0.07 * opts.walk
    hips.rotation.z = leftSwing * 0.022 * opts.walk

    torso.rotation.y = leftSwing * 0.10 * opts.walk
    torso.rotation.z = -leftSwing * 0.022 * opts.walk
    torso.rotation.x = 0.05 * opts.walk

    lLeg.rotation.x = -leftSwing * strideAmp * opts.walk
    rLeg.rotation.x = leftSwing * strideAmp * opts.walk
    lShin.rotation.x = Math.max(0.05, Math.sin(phase + 0.75) * (skirt ? 0.22 : 0.50)) * opts.walk
    rShin.rotation.x = Math.max(0.05, Math.sin(phase + Math.PI + 0.75) * (skirt ? 0.22 : 0.50)) * opts.walk
    lFoot.rotation.x = -Math.sin(phase + 0.35) * 0.20 * opts.walk
    rFoot.rotation.x = Math.sin(phase + 0.35) * 0.20 * opts.walk

    if (skirt) {
      skirt.rotation.x = Math.sin(phase) * 0.035 * opts.walk
      skirt.rotation.z = leftSwing * 0.018 * opts.walk
    }

    rArm.rotation.x = -leftSwing * 0.40 * opts.walk
    lArm.rotation.x = leftSwing * 0.40 * opts.walk
    rForeArm.rotation.x = (-0.22 - Math.max(0, leftSwing) * 0.24) * opts.walk
    lForeArm.rotation.x = (-0.22 - Math.max(0, -leftSwing) * 0.24) * opts.walk
  }

  if (opts.phone && opts.walk < 0.3 && opts.sit < 0.3) {
    phoneMesh.visible = true
    rArm.rotation.x = -0.62
    rForeArm.rotation.x = -1.2
    head.rotation.x = 0.24
  }

  if (opts.bow > 0.02) {
    torso.rotation.x += opts.bow * 0.14
    head.rotation.x += opts.bow * 0.24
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

    // 1. Hero angled at 3/4 view toward camera & conversation partner so face is always visible
    const hInst = heroInstRef.current
    if (hInst && heroGroup.current) {
      heroGroup.current.position.set(sim.heroX, 0, -0.65)
      const heroYaw =
        sim.step === 'idle'
          ? 0.28
          : sim.step === 'walk'
            ? Math.PI * 0.33
            : sim.hug > 0.25
              ? Math.PI * 0.38
              : Math.PI * 0.27
      heroGroup.current.rotation.y = heroYaw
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

    // 2. Current NPC walking along a natural curved path across the sidewalk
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
          const curveT = Math.max(0, Math.min(1, (sim.npcX - 0.72) / 6.5))
          const npcZ = -0.65 - curveT * 0.62
          npcGroup.current.position.set(sim.npcX, 0, npcZ)
          const npcYaw =
            sim.hug > 0.25
              ? -Math.PI * 0.38
              : sim.step === 'walk'
                ? -Math.PI * 0.36
                : -Math.PI * 0.27
          npcGroup.current.rotation.y = npcYaw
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
          oldGroup.current.rotation.y = -Math.PI * 0.34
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
      inst.root.rotation.y = def.speed > 0 ? Math.PI * 0.36 : def.speed < 0 ? -Math.PI * 0.36 : idx % 2 ? 0.3 : -0.3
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