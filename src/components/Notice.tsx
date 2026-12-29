import { useEffect, useRef } from 'react'

// One animated warning card for the whole app. The picture and title follow the reason.
type Kind = 'photo' | 'words' | 'offline' | 'mic' | 'file' | 'wait' | 'blocked' | 'account' | 'info'

const LOOK: Record<Kind, { title: string; color: string }> = {
  photo: { title: 'Photo not allowed', color: '#F5B800' },
  words: { title: 'Message not allowed', color: '#F5B800' },
  offline: { title: 'No internet', color: '#5AB2FF' },
  mic: { title: 'Microphone is off', color: '#B69CFF' },
  file: { title: 'Check your file', color: '#4FD1C5' },
  wait: { title: 'Please try again', color: '#5AB2FF' },
  blocked: { title: 'Could not send', color: '#FFA552' },
  account: { title: 'Check your details', color: '#FFE08A' },
  info: { title: 'Please note', color: '#5AB2FF' },
}

export function noticeKind(m: string): Kind {
  if (/photo is not allowed|nudity/i.test(m)) return 'photo'
  if (/not allowed on songjog/i.test(m)) return 'words'
  if (/internet|offline|network|failed to fetch|not connected/i.test(m)) return 'offline'
  if (/microphone/i.test(m)) return 'mic'
  if (/10 MB|only images|choose an image|process the image/i.test(m)) return 'file'
  if (/could not check|too long|not available|try again later/i.test(m)) return 'wait'
  if (/could not send|blocked|row-level/i.test(m)) return 'blocked'
  if (/password|credential|email|username|sign(ed)? ?(in|up)|registered/i.test(m)) return 'account'
  return 'info'
}

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function Art({ kind }: { kind: Kind }) {
  return (
    <svg viewBox="0 0 48 48" width="46" height="46" aria-hidden="true">
      {kind === 'photo' && (<g>
        <path {...line} className="nt-draw" d="M24 5l15 6v11c0 10-6.5 17.500-15 21C15.5 39.500 9 32 9 22V11z" />
        <g className="nt-beat"><path {...line} d="M24 16v10" /><circle cx="24" cy="32" r="2" fill="currentColor" /></g>
      </g>)}
      {kind === 'words' && (<g>
        <path {...line} className="nt-draw" d="M8 10h32v22H21l-9 8v-8H8z" />
        <path {...line} className="nt-slash" d="M14 34L36 8" />
      </g>)}
      {kind === 'offline' && (<g>
        <path {...line} className="nt-w3" d="M6 19c10-10 26-10 36 0" />
        <path {...line} className="nt-w2" d="M12 26c7-6.500 17-6.500 24 0" />
        <path {...line} className="nt-w1" d="M18 32.500c3.500-3 8.500-3 12 0" />
        <circle cx="24" cy="39" r="2.500" fill="currentColor" />
      </g>)}
      {kind === 'mic' && (<g>
        <g className="nt-float"><rect {...line} x="18" y="6" width="12" height="22" rx="6" /><path {...line} d="M12 23c0 16 24 16 24 0M24 35v7M17 42h14" /></g>
        <path {...line} className="nt-slash" d="M10 8l28 30" />
      </g>)}
      {kind === 'file' && (<g>
        <rect {...line} className="nt-draw" x="7" y="9" width="34" height="30" rx="5" />
        <path {...line} d="M10 34l9-10 7 7 5-5 8 8" />
        <circle className="nt-beat" cx="31" cy="18" r="3" fill="currentColor" />
      </g>)}
      {kind === 'wait' && (<g className="nt-turn">
        <path {...line} d="M14 7h20M14 41h20M16 7c0 10 8 12 8 17s-8 7-8 17M32 7c0 10-8 12-8 17s8 7 8 17" />
      </g>)}
      {kind === 'blocked' && (<g className="nt-shake">
        <rect {...line} x="10" y="21" width="28" height="21" rx="5" />
        <path {...line} d="M16 21v-6a8 8 0 0 1 16 0v6M24 29v5" />
      </g>)}
      {kind === 'account' && (<g>
        <circle {...line} className="nt-draw" cx="24" cy="16" r="8" />
        <path {...line} className="nt-draw" d="M9 41c1-18 29-18 30 0" />
      </g>)}
      {kind === 'info' && (<g>
        <circle {...line} className="nt-draw" cx="24" cy="24" r="18" />
        <g className="nt-beat"><path {...line} d="M24 22v11" /><circle cx="24" cy="15" r="2.200" fill="currentColor" /></g>
      </g>)}
    </svg>
  )
}

const CSS = `
.nt{display:flex;gap:14px;align-items:center;position:relative;overflow:hidden;text-align:left;padding:14px 16px;border-radius:18px;
 background:#0B1F4A;border:1px solid color-mix(in srgb,currentColor 35%,transparent);box-shadow:0 16px 40px rgba(0,0,0,.45)}
.nt-float-card{position:fixed;left:12px;right:12px;bottom:calc(92px + env(safe-area-inset-bottom));max-width:430px;margin:0 auto;z-index:60}
.nt-icon{position:relative;display:grid;place-items:center;flex:none;width:58px;height:58px;border-radius:50%;background:color-mix(in srgb,currentColor 14%,transparent)}
.nt-title{display:block;font-weight:600;font-size:15px}
.nt-text{display:block;margin-top:2px;font-size:13px;line-height:1.4;color:#E8ECF4;overflow-wrap:anywhere}
.nt-action{margin-top:8px;padding:5px 14px;border-radius:99px;font-size:13px;font-weight:600;background:currentColor}
.nt-action span{color:#050B1E}
.nt-close{align-self:flex-start;font-size:22px;line-height:1;color:#AEB8CC;padding:0 2px}
.nt-bar{position:absolute;left:0;bottom:0;height:3px;width:100%;background:currentColor;transform-origin:left}
@media (prefers-reduced-motion:no-preference){
 .nt{animation:nt-in .45s cubic-bezier(.2,1.3,.4,1) both}
 .nt-icon::before,.nt-icon::after{content:"";position:absolute;inset:0;border-radius:50%;border:2px solid currentColor;opacity:0;animation:nt-ring 2s ease-out infinite}
 .nt-icon::after{animation-delay:1s}
 .nt-draw{stroke-dasharray:160;animation:nt-draw 1s ease both}
 .nt-slash{stroke-dasharray:50;animation:nt-draw .5s .45s ease both}
 .nt-beat{transform-box:fill-box;transform-origin:center;animation:nt-beat 1.2s ease-in-out infinite}
 .nt-float{animation:nt-float 1.8s ease-in-out infinite}
 .nt-turn{transform-origin:24px 24px;animation:nt-turn 2.2s ease-in-out infinite}
 .nt-shake{animation:nt-shake 1.6s ease-in-out infinite}
 .nt-w1,.nt-w2,.nt-w3{animation:nt-wave 1.5s ease-in-out infinite}
 .nt-w2{animation-delay:.2s}.nt-w3{animation-delay:.4s}
 .nt-bar{animation:nt-time 7s linear forwards}
}
@keyframes nt-in{from{opacity:0;transform:translateY(24px) scale(.94)}}
@keyframes nt-ring{0%{transform:scale(.8);opacity:.7}100%{transform:scale(1.35);opacity:0}}
@keyframes nt-draw{from{stroke-dashoffset:160}to{stroke-dashoffset:0}}
@keyframes nt-beat{50%{transform:scale(1.18)}}
@keyframes nt-float{50%{transform:translateY(-3px)}}
@keyframes nt-turn{0%,35%{transform:rotate(0)}65%,100%{transform:rotate(180deg)}}
@keyframes nt-shake{0%,60%,100%{transform:translateX(0)}68%,84%{transform:translateX(-3px)}76%,92%{transform:translateX(3px)}}
@keyframes nt-wave{0%,100%{opacity:.25}50%{opacity:1}}
@keyframes nt-time{to{transform:scaleX(0)}}
`

type Props = {
  message: string
  onClose?: () => void // with this, the card floats and closes by itself
  action?: { label: string; onClick: () => void }
}

export default function Notice({ message, onClose, action }: Props) {
  const kind = noticeKind(message)
  const close = useRef(onClose)
  close.current = onClose
  const floating = Boolean(onClose)
  useEffect(() => {
    if (!floating) return
    const t = window.setTimeout(() => close.current?.(), 7000)
    return () => window.clearTimeout(t)
  }, [message, floating])

  return (
    <div role="alert" key={message} className={floating ? 'nt nt-float-card' : 'nt'} style={{ color: LOOK[kind].color }}>
      <style>{CSS}</style>
      <span className="nt-icon"><Art kind={kind} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="nt-title">{LOOK[kind].title}</span>
        <span className="nt-text">{message}</span>
        {action && (
          <button type="button" onClick={action.onClick} className="nt-action"><span>{action.label}</span></button>
        )}
      </span>
      {onClose && <button type="button" onClick={onClose} aria-label="Close" className="nt-close">&times;</button>}
      {onClose && <span className="nt-bar" />}
    </div>
  )
}
