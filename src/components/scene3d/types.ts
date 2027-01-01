export type G2 = 'm' | 'f'
export type Want = G2 | 'any'
export type Step = 'idle' | 'walk' | 'ask' | 'no' | 'bye' | 'yes' | 'meet'
export type Act = 'stroll' | 'phone' | 'paper' | 'tea' | 'bag' | 'sit'

export interface WalkSceneProps {
  searching: boolean
  found: boolean
  me: G2
  want: Want
  peer: G2 | null
  onMet: () => void
}

export interface CharacterProfile {
  id: string
  g: G2
  modelKey: string
  jacketTint?: string
  hairTint?: string
  heightMeters: number
  hasCap?: boolean
  hasHijab?: boolean
}

export const HERO_PROFILE: Record<G2, CharacterProfile> = {
  m: { id: 'hero-m', g: 'm', modelKey: 'hero-male', jacketTint: '#1e2744', heightMeters: 1.72 },
  f: { id: 'hero-f', g: 'f', modelKey: 'hero-female', jacketTint: '#2f6f8f', heightMeters: 1.63 },
}

export const MEN_PROFILES: CharacterProfile[] = [
  { id: 'm1', g: 'm', modelKey: 'male-1', jacketTint: '#3c8f73', heightMeters: 1.71 },
  { id: 'm2', g: 'm', modelKey: 'male-2', jacketTint: '#eef1f6', heightMeters: 1.68, hasCap: true },
  { id: 'm3', g: 'm', modelKey: 'male-3', jacketTint: '#b9822f', heightMeters: 1.75 },
  { id: 'm4', g: 'm', modelKey: 'male-4', jacketTint: '#4c7fd8', heightMeters: 1.70 },
]

export const WOMEN_PROFILES: CharacterProfile[] = [
  { id: 'f1', g: 'f', modelKey: 'female-1', jacketTint: '#d9645a', heightMeters: 1.62 },
  { id: 'f2', g: 'f', modelKey: 'female-2', jacketTint: '#6d55a8', heightMeters: 1.60, hasHijab: true },
  { id: 'f3', g: 'f', modelKey: 'female-3', jacketTint: '#2f8c86', heightMeters: 1.65 },
  { id: 'f4', g: 'f', modelKey: 'female-4', jacketTint: '#8d3f63', heightMeters: 1.61, hasHijab: true },
]

export const ASK_LINES = [
  'আসসালামু আলাইকুম, একটু কথা বলবেন?',
  'হ্যালো! কথা বলার সময় হবে?',
  'কেমন আছেন? একটু গল্প করবেন?',
  'নতুন বন্ধু খুঁজছি, কথা বলবেন?',
  'আপনার দিনটা কেমন গেল?',
  'পাঁচ মিনিট গল্প করা যাবে?',
]

export const NO_LINES = [
  'দুঃখিত, এখন ব্যস্ত',
  'আজ না, ভালো থাকবেন',
  'একটু তাড়া আছে',
  'মাফ করবেন, এখন পারছি না',
  'অন্য একদিন, কেমন?',
  'পরে কথা হবে',
]

export const BYE_LINES = [
  'ঠিক আছে, ভালো থাকবেন',
  'আচ্ছা, ধন্যবাদ',
  'কোনো সমস্যা নেই',
  'আপনার দিন ভালো কাটুক',
]

export const YES_LINES = [
  'হ্যাঁ, অবশ্যই!',
  'ওয়ালাইকুম আসসালাম, বলুন',
  'চলুন, গল্প করি!',
  'জি, খুব ভালো লাগবে',
]

export const GLAD_LINES = [
  'আলাপ করে ভালো লাগবে!',
  'ধন্যবাদ! চলুন শুরু করি',
  'অনেক খুশি হলাম!',
]

export const SALAM_ASK = 'আসসালামু আলাইকুম'
export const SALAM_REPLY = 'ওয়ালাইকুমুস সালাম'

export const ACTS_ORDER: Act[] = ['phone', 'stroll', 'paper', 'sit', 'bag', 'tea']
export const PASSER_DEFS: { x: number; speed: number; z: number; scale: number; profile: CharacterProfile; mode?: 'chat' | 'gaze'; act?: Act }[] = [
  { x: -16, speed: 0.95, z: -2.0, scale: 0.97, profile: MEN_PROFILES[0], act: 'bag' },
  { x: -15.1, speed: 0.95, z: -2.35, scale: 0.95, profile: WOMEN_PROFILES[1] },
  { x: 4, speed: -0.68, z: -2.15, scale: 0.96, profile: MEN_PROFILES[2], act: 'tea' },
  { x: 11, speed: -1.1, z: -1.85, scale: 0.99, profile: WOMEN_PROFILES[2], act: 'phone' },
  { x: 17, speed: 0, z: -2.45, scale: 0.95, profile: MEN_PROFILES[3], mode: 'chat' },
  { x: 18.1, speed: 0, z: -2.42, scale: 0.95, profile: WOMEN_PROFILES[3], mode: 'chat' },
  { x: 24, speed: 0.78, z: -2.2, scale: 0.98, profile: MEN_PROFILES[1], mode: 'gaze' },
  { x: 9, speed: 0, z: -2.55, scale: 0.95, profile: WOMEN_PROFILES[0], act: 'sit' },
]

export interface BubbleTarget {
  id: string
  text: string
  mine: boolean
  worldX: number
  worldY: number
  worldZ: number
  scale: number
}

export interface SimSnapshot {
  step: Step
  t: number
  clock: number
  worldOffset: number
  walk: number
  heroX: number
  npcX: number
  oldX: number
  npcIndex: number
  oldIndex: number
  npcProfile: CharacterProfile
  oldProfile: CharacterProfile
  npcAct: Act
  oldAct: Act
  npcBusy: number
  npcSit: number
  npcWalk: number
  oldWalk: number
  oldSit: number
  oldDeep: number
  hug: number
  bow: number
  wave: number
  nod: number
  shake: number
  heroTalk: boolean
  npcTalk: boolean
  sameGender: boolean
  heartsActive: boolean
  heartsTime: number
  bubble: BubbleTarget | null
}