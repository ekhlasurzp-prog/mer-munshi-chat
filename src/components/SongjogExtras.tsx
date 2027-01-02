import { useState } from 'react'

export type SongjogCard = {
  id: string
  title: string
  defaultText: string
  grad: string
}

export const CARDS: SongjogCard[] = [
  { id: 'salam', title: 'Peace & Blessings', defaultText: 'Wishing you a peaceful and blessed day ahead.', grad: 'from-[#166534] to-[#0f766e]' },
  { id: 'cha', title: 'Tea & Chat', defaultText: 'How about catching up over a cup of tea?', grad: 'from-[#92400e] to-[#b45309]' },
  { id: 'dua', title: 'In My Prayers', defaultText: 'Keeping you in my prayers for health and happiness.', grad: 'from-[#1e40af] to-[#3f7be0]' },
  { id: 'care', title: 'Here for You', defaultText: 'Whenever things feel heavy, I am always here to listen.', grad: 'from-[#6d28d9] to-[#9333ea]' },
  { id: 'thanks', title: 'Many Thanks', defaultText: 'Truly grateful for your kindness and time.', grad: 'from-[#be185d] to-[#e11d48]' },
]

export const ICEBREAKERS = [
  'What is one small memory that still makes you smile whenever you think of it?',
  'Tea or coffee — which do you prefer, and why?',
  'What is your favorite place to visit in your hometown?',
  'What is one childhood dream you still hope to achieve?',
  'Name a book or movie that changed the way you think.',
  'What do you enjoy doing most on a rainy afternoon?',
  'What is the kindest compliment a stranger has ever given you?',
  'How would you describe your day in just three words?',
  'Which comfort food can you never say no to?',
  'What is one skill you would love to master next?',
]

const iconProps = {
  viewBox: '0 0 24 24',
  width: 20,
  height: 20,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true as const,
}

export const CameraIcon = () => (
  <svg {...iconProps}>
    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
    <circle cx="12" cy="13" r="4" />
  </svg>
)

export const MicIcon = () => (
  <svg {...iconProps}>
    <rect x="9" y="2" width="6" height="11" rx="3" />
    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
    <line x1="12" y1="19" x2="12" y2="23" />
    <line x1="8" y1="23" x2="16" y2="23" />
  </svg>
)

export const LockIcon = ({ open = false, size = 18 }: { open?: boolean; size?: number }) => (
  <svg {...iconProps} width={size} height={size}>
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    {open ? <path d="M7 11V7a5 5 0 0 1 9.9-1" /> : <path d="M7 11V7a5 5 0 0 1 10 0v4" />}
  </svg>
)

export const CardIcon = () => (
  <svg {...iconProps} width={18} height={18}>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="M3 10h18" />
    <path d="M7 15h4" />
  </svg>
)

export const DiceIcon = () => (
  <svg {...iconProps}>
    <rect x="3" y="3" width="18" height="18" rx="3" />
    <circle cx="8.5" cy="8.5" r="1" fill="currentColor" />
    <circle cx="15.5" cy="8.5" r="1" fill="currentColor" />
    <circle cx="12" cy="12" r="1" fill="currentColor" />
    <circle cx="8.5" cy="15.5" r="1" fill="currentColor" />
    <circle cx="15.5" cy="15.5" r="1" fill="currentColor" />
  </svg>
)

function CardGlyph({ id }: { id: string }) {
  if (id === 'salam') {
    return (
      <svg {...iconProps} width={18} height={18}>
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </svg>
    )
  }
  if (id === 'cha') {
    return (
      <svg {...iconProps} width={18} height={18}>
        <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
        <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
        <line x1="6" y1="1" x2="6" y2="4" />
        <line x1="10" y1="1" x2="10" y2="4" />
        <line x1="14" y1="1" x2="14" y2="4" />
      </svg>
    )
  }
  if (id === 'dua') {
    return (
      <svg {...iconProps} width={18} height={18}>
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
      </svg>
    )
  }
  if (id === 'care') {
    return (
      <svg {...iconProps} width={18} height={18}>
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    )
  }
  return (
    <svg {...iconProps} width={18} height={18}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  )
}

const SECRET_TAG = '[[SJ_SECRET]]'
const CARD_RE = /^\[\[SJ_CARD:([a-z]+)\]\](?:\s*(.*))?$/s
const LONG_TEXT = 300

export const encodeSecret = (text: string) => `${SECRET_TAG}${text}`
export const encodeCard = (id: string, note = '') => `[[SJ_CARD:${id}]]${note.trim() ? ' ' + note.trim() : ''}`

export function pickIcebreaker(current = ''): string {
  const pool = ICEBREAKERS.filter((q) => q !== current)
  return pool[Math.floor(Math.random() * pool.length)] ?? ICEBREAKERS[0]
}

export function previewSpecial(body: string | null | undefined): string {
  if (!body) return ''
  if (body.startsWith(SECRET_TAG)) return 'Secret message'
  const m = body.match(CARD_RE)
  if (m) {
    const card = CARDS.find((c) => c.id === m[1])
    if (card) return `${card.title}${m[2] ? ': ' + m[2] : ''}`
  }
  return body
}

function PlainBody({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  if (text.length <= LONG_TEXT) return <p className="whitespace-pre-wrap break-words">{text}</p>
  return (
    <p className="whitespace-pre-wrap break-words">
      {open ? text : text.slice(0, LONG_TEXT) + '...'}{' '}
      <button type="button" className="font-semibold underline"
        onClick={(e) => { e.stopPropagation(); setOpen(!open) }}>
        {open ? 'See less' : 'See more'}
      </button>
    </p>
  )
}

export function RichBody({ text, mine }: { text: string; mine: boolean }) {
  const [revealed, setRevealed] = useState(false)

  if (text.startsWith(SECRET_TAG)) {
    const secret = text.slice(SECRET_TAG.length)
    return (
      <div onClick={(e) => { e.stopPropagation(); setRevealed((v) => !v) }} className="cursor-pointer select-none">
        <p className={`mb-1 flex items-center gap-1.5 text-[11px] font-semibold ${mine ? 'text-white/90' : 'text-[#2f62c4]'}`}>
          <LockIcon open={revealed} size={13} />
          <span>{revealed ? 'Secret message • Tap to hide' : 'Secret message • Tap to reveal'}</span>
        </p>
        <p className={`whitespace-pre-wrap break-words rounded-xl px-2 py-1 transition duration-300 ${
          revealed ? 'blur-0' : 'bg-black/10 blur-[6px]'
        }`}>
          {secret}
        </p>
      </div>
    )
  }

  const m = text.match(CARD_RE)
  if (m) {
    const card = CARDS.find((c) => c.id === m[1])
    if (card) {
      return (
        <div className={`my-0.5 min-w-[210px] rounded-2xl bg-gradient-to-br ${card.grad} p-3 text-white shadow-sm`}>
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/20">
              <CardGlyph id={card.id} />
            </span>
            <span className="text-sm font-semibold leading-tight">{card.title}</span>
          </div>
          <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-white/95">
            {m[2]?.trim() || card.defaultText}
          </p>
        </div>
      )
    }
  }

  return <PlainBody text={text} />
}

export function CardTray({
  onPickCard,
  onPickIcebreaker,
  onClose,
}: {
  onPickCard: (cardId: string, note: string) => void
  onPickIcebreaker: (question: string) => void
  onClose: () => void
}) {
  const [note, setNote] = useState('')
  return (
    <div className="border-t border-navy-700 bg-navy-900 p-3 shadow-lg">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-gold-200">Greeting Cards &amp; Icebreakers</span>
        <button type="button" onClick={onClose} aria-label="Close"
          className="grid h-7 w-7 place-items-center rounded-full text-silver-500 hover:bg-navy-800">&times;</button>
      </div>
      <input
        className="field mb-2.5 !rounded-xl !py-2 text-sm"
        value={note}
        maxLength={140}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Add a personal note (optional)"
      />
      <div className="flex gap-2 overflow-x-auto pb-1">
        {CARDS.map((c) => (
          <button
            type="button"
            key={c.id}
            onClick={() => onPickCard(c.id, note)}
            className={`flex shrink-0 items-center gap-2 rounded-xl bg-gradient-to-br ${c.grad} px-3 py-2 text-left text-white shadow-sm transition active:scale-95`}
          >
            <span className="grid h-7 w-7 place-items-center rounded-full bg-white/20">
              <CardGlyph id={c.id} />
            </span>
            <span className="text-xs font-semibold">{c.title}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => onPickIcebreaker(pickIcebreaker())}
          className="flex shrink-0 items-center gap-2 rounded-xl border border-gold-400/50 bg-navy-800 px-3 py-2 text-left text-gold-200 transition active:scale-95"
        >
          <span className="grid h-7 w-7 place-items-center rounded-full bg-gold-400/15">
            <DiceIcon />
          </span>
          <span className="text-xs font-semibold">Icebreaker</span>
        </button>
      </div>
    </div>
  )
}
