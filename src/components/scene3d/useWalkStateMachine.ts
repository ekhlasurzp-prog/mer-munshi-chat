import { useEffect, useRef } from 'react'
import {
  ACTS_ORDER,
  ASK_LINES,
  BYE_LINES,
  CharacterProfile,
  GLAD_LINES,
  MEN_PROFILES,
  NO_LINES,
  SALAM_ASK,
  SALAM_REPLY,
  SimSnapshot,
  Step,
  WalkSceneProps,
  WOMEN_PROFILES,
  YES_LINES,
} from './types'

const smooth = (k: number) => {
  const x = Math.max(0, Math.min(1, k))
  return x * x * (3 - 2 * x)
}

const walks = (act: string) => act === 'stroll' || act === 'bag'

// Real-world meter layout along the sidewalk (Z = -0.65m)
const HERO_REST_X = -0.68
const MEET_GAP = 1.34
const SPAWN_X = 9.5
const WALK_SPEED = 1.38 // meters/sec synchronized with Walk animation clip

export function useWalkStateMachine(props: WalkSceneProps) {
  const live = useRef(props)
  live.current = props

  const simRef = useRef<SimSnapshot>({
    step: 'idle',
    t: 0,
    clock: 0,
    worldOffset: 0,
    walk: 0,
    heroX: 0,
    npcX: SPAWN_X,
    oldX: -20,
    npcIndex: 0,
    oldIndex: 0,
    npcProfile: WOMEN_PROFILES[0],
    oldProfile: MEN_PROFILES[0],
    npcAct: 'phone',
    oldAct: 'stroll',
    npcBusy: 1,
    npcSit: 0,
    npcWalk: 0,
    oldWalk: 0,
    oldSit: 0,
    oldDeep: 0,
    hug: 0,
    bow: 0,
    wave: 0,
    nod: 0,
    shake: 0,
    heroTalk: false,
    npcTalk: false,
    sameGender: false,
    heartsActive: false,
    heartsTime: 0,
    bubble: null,
  })

  const internal = useRef({
    step: 'idle' as Step,
    t: 0,
    clock: 0,
    worldOffset: 0,
    walk: 0,
    n: 0,
    oldN: 0,
    told: false,
    npcX: SPAWN_X,
    oldX: -20,
    busy: 1,
    sitting: 0,
    npcWalk: 0,
    oldDeep: 0,
    npc: WOMEN_PROFILES[0] as CharacterProfile,
    old: MEN_PROFILES[0] as CharacterProfile,
    pending: 0,
  })

  const pickNpc = (index: number): CharacterProfile => {
    const L = live.current
    const g2 = L.found && L.peer ? L.peer : L.want !== 'any' ? L.want : index % 2 ? 'm' : 'f'
    const list = g2 === 'm' ? MEN_PROFILES : WOMEN_PROFILES
    return list[Math.floor(index / (L.want === 'any' ? 2 : 1)) % list.length]
  }

  // Accessibility: skip long walking for reduced-motion preference
  useEffect(() => {
    if (!props.found || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setTimeout(() => live.current.onMet(), 600)
    return () => window.clearTimeout(timer)
  }, [props.found])

  const advance = (deltaSec: number) => {
    const st = internal.current
    const L = live.current
    const STEP = 1 / 60
    st.pending += Math.min(0.1, deltaSec)

    const to = (next: Step) => {
      st.step = next
      st.t = 0
    }

    while (st.pending >= STEP) {
      st.pending -= STEP
      const dt = STEP
      st.t += dt
      st.clock += dt

      if (!L.searching && !L.found) {
        if (st.step !== 'idle') {
          to('idle')
          st.oldX = -20
        }
      } else if (st.step === 'idle') {
        st.npc = pickNpc(st.n)
        st.npcX = SPAWN_X
        st.told = false
        st.busy = 1
        st.sitting = ACTS_ORDER[st.n % 6] === 'sit' ? 1 : 0
        to('walk')
      }

      st.walk += ((st.step === 'walk' ? 1 : 0) - st.walk) * Math.min(1, dt * 7)
      const speedMul = L.found ? 1.18 : 1.0
      if (st.walk > 0.02) {
        const d = dt * WALK_SPEED * speedMul * st.walk
        st.worldOffset += d
        st.oldX -= d
        if (st.step === 'walk') {
          st.npcX -= d
          if (walks(ACTS_ORDER[st.n % 6])) st.npcX -= 0.55 * dt
          if (st.npcX <= HERO_REST_X + MEET_GAP) {
            st.npcX = HERO_REST_X + MEET_GAP
            to('ask')
          }
        }
      }

      if (st.step === 'ask' && st.t > 1.7) {
        to(L.found && (!L.peer || st.npc.g === L.peer) ? 'yes' : 'no')
      }
      if (st.step === 'no' && st.t > 1.5) to('bye')
      if (st.step === 'bye' && st.t > 1.0) {
        st.old = st.npc
        st.oldX = st.npcX
        st.oldN = st.n
        st.oldDeep = 0
        st.n += 1
        st.npc = pickNpc(st.n)
        st.npcX = SPAWN_X
        st.busy = 1
        st.sitting = ACTS_ORDER[st.n % 6] === 'sit' ? 1 : 0
        to('walk')
      }
      if (st.step === 'yes' && st.t > 1.3) to('meet')
      if (st.step === 'meet' && st.t > 3.4 && !st.told) {
        st.told = true
        L.onMet()
      }

      const answering = st.step !== 'walk' && st.step !== 'idle'
      st.busy += ((answering ? 0 : 1) - st.busy) * Math.min(1, dt * 5)
      if (answering) st.sitting = Math.max(0, st.sitting - dt * 2.2)
      st.npcWalk += (((st.step === 'walk' && walks(ACTS_ORDER[st.n % 6])) ? 1 : 0) - st.npcWalk) * Math.min(1, dt * 7)

      if (st.oldX > -12 && walks(ACTS_ORDER[st.oldN % 6])) {
        st.oldX -= 0.85 * dt
        st.oldDeep = Math.min(1, st.oldDeep + dt * 2.2)
      }
    }

    const same = st.npc.g === L.me
    const k = st.step === 'meet' ? smooth(st.t / 0.9) : 0
    const hug = same ? k : 0
    const bow = same ? 0 : k
    const heroX = st.step === 'idle' ? 0 : HERO_REST_X + hug * 0.42 - bow * 0.18
    const npcX = st.npcX - hug * 0.42 + bow * 0.18

    const wave =
      st.step === 'ask'
        ? smooth(st.t * 3) * (1 - smooth((st.t - 1.3) * 3))
        : st.step === 'idle'
          ? 0.35
          : 0
    const nod = st.step === 'bye' ? Math.sin(st.t * 6) : st.step === 'yes' ? Math.sin(st.t * 8) : 0
    const shake = st.step === 'no' ? Math.sin(st.t * 9) * (1 - smooth(st.t - 0.6)) : 0
    const heroTalk =
      (st.step === 'ask' && st.t < 1.2) ||
      st.step === 'bye' ||
      (st.step === 'meet' && (same ? st.t > 1 : st.t > 0.4 && st.t < 1.85))
    const npcTalk =
      ((st.step === 'no' || st.step === 'yes') && st.t < 1.0) ||
      (st.step === 'meet' && !same && st.t >= 1.85)

    const pop = smooth(st.t * 5)
    let bubble: SimSnapshot['bubble'] = null
    if (st.step === 'ask') {
      bubble = { id: `ask-${st.n}`, text: ASK_LINES[st.n % ASK_LINES.length], mine: true, worldX: heroX, worldY: 1.92, worldZ: -0.65, scale: pop }
    } else if (st.step === 'no') {
      bubble = { id: `no-${st.n}`, text: NO_LINES[st.n % NO_LINES.length], mine: false, worldX: npcX, worldY: 1.86, worldZ: -0.65, scale: pop }
    } else if (st.step === 'bye') {
      bubble = { id: `bye-${st.n}`, text: BYE_LINES[st.n % BYE_LINES.length], mine: true, worldX: heroX, worldY: 1.92, worldZ: -0.65, scale: pop }
    } else if (st.step === 'yes') {
      bubble = { id: `yes-${st.n}`, text: YES_LINES[st.n % YES_LINES.length], mine: false, worldX: npcX, worldY: 1.86, worldZ: -0.65, scale: pop }
    } else if (st.step === 'meet') {
      if (same && st.t > 0.9) {
        bubble = {
          id: `glad-${st.n}`,
          text: GLAD_LINES[st.n % GLAD_LINES.length],
          mine: true,
          worldX: (heroX + npcX) / 2,
          worldY: 2.02,
          worldZ: -0.65,
          scale: smooth((st.t - 0.9) * 5),
        }
      } else if (!same && st.t > 0.4 && st.t < 1.9) {
        bubble = { id: `salam-a-${st.n}`, text: SALAM_ASK, mine: true, worldX: heroX, worldY: 1.92, worldZ: -0.65, scale: smooth((st.t - 0.4) * 5) }
      } else if (!same && st.t >= 1.9) {
        bubble = { id: `salam-r-${st.n}`, text: SALAM_REPLY, mine: false, worldX: npcX, worldY: 1.86, worldZ: -0.65, scale: smooth((st.t - 1.9) * 5) }
      }
    }

    const oldAct = ACTS_ORDER[st.oldN % 6]
    simRef.current = {
      step: st.step,
      t: st.t,
      clock: st.clock,
      worldOffset: st.worldOffset,
      walk: st.walk,
      heroX,
      npcX,
      oldX: st.oldX,
      npcIndex: st.n,
      oldIndex: st.oldN,
      npcProfile: st.npc,
      oldProfile: st.old,
      npcAct: ACTS_ORDER[st.n % 6],
      oldAct,
      npcBusy: st.busy,
      npcSit: st.sitting,
      npcWalk: st.npcWalk,
      oldWalk: walks(oldAct) ? 1 : 0,
      oldSit: oldAct === 'sit' ? 1 : 0,
      oldDeep: st.oldDeep,
      hug,
      bow,
      wave,
      nod,
      shake,
      heroTalk,
      npcTalk,
      sameGender: same,
      heartsActive: st.step === 'meet' && same && st.t > 0.9,
      heartsTime: st.t,
      bubble,
    }
  }

  return { simRef, advance }
}