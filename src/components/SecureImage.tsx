import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

// A private photo is drawn on a canvas, so there is no image address to open or save.
// Its link works for only 60 seconds and is never shown. Tapping opens a full-screen viewer.
// Nothing here can stop a screenshot or a photo taken with another phone.
const cache = new Map<string, ImageBitmap>()
const order: string[] = []

async function loadBitmap(path: string): Promise<ImageBitmap> {
  const hit = cache.get(path)
  if (hit) return hit
  const sb = supabase
  if (!sb) throw new Error('offline')
  const { data, error } = await sb.storage.from('attachments').createSignedUrl(path, 60)
  if (error || !data) throw new Error('link')
  const res = await fetch(data.signedUrl, { cache: 'no-store', signal: AbortSignal.timeout(40000) })
  if (!res.ok) throw new Error('download')
  const bmp = await createImageBitmap(await res.blob())
  cache.set(path, bmp)
  order.push(path)
  if (order.length > 30) {
    const old = order.shift()!
    cache.get(old)?.close()
    cache.delete(old)
  }
  return bmp
}

function Pic({ bmp, maxW, className, onClick }: { bmp: ImageBitmap; maxW: number; className: string; onClick?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const s = Math.min(1, maxW / bmp.width)
    c.width = Math.round(bmp.width * s)
    c.height = Math.round(bmp.height * s)
    c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height)
  }, [bmp, maxW])
  return <canvas ref={ref} onClick={onClick} onContextMenu={(e) => e.preventDefault()} className={`select-none ${className}`} style={{ WebkitTouchCallout: 'none' }} />
}

export default function SecureImage({ path }: { path: string }) {
  const [bmp, setBmp] = useState<ImageBitmap | null>(cache.get(path) ?? null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (bmp) return
    let ok = true
    loadBitmap(path).then((b) => { if (ok) setBmp(b) }).catch(() => { if (ok) setFailed(true) })
    return () => { ok = false }
  }, [path])
  if (failed) return <p className="text-xs opacity-70">Photo (needs internet)</p>
  if (!bmp) return <p className="text-xs opacity-70">Loading...</p>
  return (
    <>
      <Pic bmp={bmp} maxW={300} className="max-h-64 max-w-full rounded-lg" onClick={() => setOpen(true)} />
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-2"
          onClick={(e) => { e.stopPropagation(); setOpen(false) }} onContextMenu={(e) => e.preventDefault()}>
          <button aria-label="Close" className="absolute right-4 top-4 text-4xl leading-none text-white">&times;</button>
          <Pic bmp={bmp} maxW={1280} className="max-h-[88vh] max-w-full" />
        </div>
      )}
    </>
  )
}
