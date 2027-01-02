import { useEffect, useRef, useState } from 'react'
import LiveLogo from './LiveLogo'

const BG = '#F4F7FF'
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

export default function Splash({ onDone }: { onDone: () => void }) {
  const [fade, setFade] = useState(false)
  const [playing, setPlaying] = useState(false)
  const started = useRef(false)
  const finished = useRef(false)

  const finish = () => {
    if (finished.current) return
    finished.current = true
    setFade(true)
    window.setTimeout(onDone, 300)
  }

  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const prev = meta?.content ?? '#F4F7FF'
    if (meta) meta.content = BG

    const notReady = window.setTimeout(() => {
      if (!started.current) finish()
    }, 1800)
    const hardStop = window.setTimeout(finish, 5500)

    return () => {
      window.clearTimeout(notReady)
      window.clearTimeout(hardStop)
      if (meta) meta.content = prev
    }
  }, [])

  return (
    <div
      onClick={finish}
      style={{ background: playing ? '#fdfdfd' : BG, opacity: fade ? 0 : 1, transition: 'opacity 300ms' }}
      className="fixed inset-0 z-50 flex items-center justify-center"
    >
      {!playing && (
        <div className="flex flex-col items-center gap-3">
          <LiveLogo size={76} />
        </div>
      )}
      <video
        src="/splash.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        poster={BLANK}
        onPlaying={() => {
          started.current = true
          setPlaying(true)
        }}
        style={{ opacity: playing ? 1 : 0 }}
        onLoadedData={(e) => {
          e.currentTarget.play().catch(() => finish())
        }}
        onEnded={finish}
        onError={finish}
        className="absolute inset-0 h-full w-full object-contain"
      />
    </div>
  )
}