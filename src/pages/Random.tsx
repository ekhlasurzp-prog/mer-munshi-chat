import { useEffect, useRef, useState } from 'react'
import Avatar from '../components/Avatar'
import GenderPicker from '../components/GenderPicker'
import Notice from '../components/Notice'
import WalkScene from '../components/WalkScene'
import { usePresence } from '../lib/presence'
import { Details, Gender, getDetails, getGender, saveGender } from '../lib/profile'
import { supabase } from '../lib/supabase'

// Random one-to-one chat. Nothing is saved on the phone; leaving deletes the chat on the server.
type Peer = { chat_id: string; peer_id: string; peer_name: string; peer_avatar: string | null; peer_gender?: Gender }
type Want = Gender | 'any'
const WANTS = [['f', 'মহিলা খুঁজুন'], ['m', 'পুরুষ খুঁজুন'], ['any', 'উভয়']] as const
const savedWant = (): Want => { try { const w = localStorage.getItem('sj-want'); return w === 'm' || w === 'f' ? w : 'any' } catch { return 'any' } }
type Line = { id: number; mine: boolean; body: string; image_path: string | null }
type Person = { id: string; username: string; avatar: string | null }

const call = (body: Record<string, unknown>) => supabase!.functions.invoke('random-chat', { body })
const purge = () => { call({ action: 'purge' }).catch(() => {}) }

// Makes the photo small and always JPEG (this also removes the location stored in the file)
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file)
  const k = Math.min(1, 1280 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k)
  c.height = Math.round(img.height * k)
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.82).split(',')[1]
}

export default function Random() {
  const [me, setMe] = useState('')
  const [gender, setGender] = useState<Gender | null | undefined>(undefined) // null: not chosen yet
  const [choice, setChoice] = useState<Gender | null>(null)
  const [want, setWant] = useState<Want>(savedWant)
  const [searching, setSearching] = useState(false)
  const [met, setMet] = useState<Peer | null>(null) // found, while the hug is playing
  const [peer, setPeer] = useState<Peer | null>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [ended, setEnded] = useState(false)
  const [reported, setReported] = useState(false)
  const [iFollow, setIFollow] = useState(false)
  const [followsMe, setFollowsMe] = useState(false)
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [following, setFollowing] = useState<Person[]>([])
  const [followers, setFollowers] = useState(0)
  const [about, setAbout] = useState<Details | null>(null)
  const pres = usePresence()
  const chatRef = useRef<string | null>(null)
  const lastId = useRef(0)
  const bottom = useRef<HTMLDivElement>(null)
  const active = Object.keys(pres.online).length

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) { window.location.replace('#/login'); return }
      const uid = data.session.user.id
      setMe(uid)
      getGender(uid).then(setGender).catch((e) => setErr(e.message))
    })
    purge()
    // Leaving this page leaves the chat
    return () => {
      const cid = chatRef.current
      chatRef.current = null
      supabase!.rpc(cid ? 'random_leave' : 'random_cancel', cid ? { cid } : {}).then(() => purge())
    }
  }, [])

  async function loadFollows() {
    const { data } = await supabase!.rpc('random_follow_lists')
    if (data) { setFollowing(data.following); setFollowers(data.followers) }
  }
  useEffect(() => { if (me && !peer) loadFollows() }, [me, peer])

  // Search: ask every 3 seconds until someone is found
  useEffect(() => {
    if (!searching) return
    let stop = false
    let t: number | undefined
    const go = async () => {
      const { data, error } = await supabase!.rpc('random_next', { want })
      if (stop) {
        // Found someone after "Cancel" or after leaving the page
        if (data?.chat_id) supabase!.rpc('random_leave', { cid: data.chat_id }).then(() => purge())
        return
      }
      if (error) { setErr(error.message); setSearching(false); return }
      if (data?.chat_id) {
        chatRef.current = data.chat_id
        lastId.current = 0
        setLines([]); setUrls({}); setEnded(false); setReported(false); setIFollow(false); setFollowsMe(false); setText('')
        setMet(data as Peer)
        setSearching(false)
        return
      }
      t = window.setTimeout(go, 3000)
    }
    go()
    return () => { stop = true; window.clearTimeout(t) }
  }, [searching])

  // Open the chat after the hug; also if the animation could not run
  const openMet = () => { if (met && chatRef.current === met.chat_id) { setPeer(met); setMet(null) } }
  useEffect(() => {
    if (!met) return
    const t = window.setTimeout(openMet, 18000)
    return () => window.clearTimeout(t)
  }, [met])

  useEffect(() => {
    setAbout(null)
    let stop = false
    if (peer) getDetails([peer.peer_id]).then((d) => { if (!stop) setAbout(d[peer.peer_id] ?? null) })
    return () => { stop = true }
  }, [peer])

  // While chatting: fetch new messages every 2 seconds
  useEffect(() => {
    if (!peer || ended) return
    let stop = false
    let t: number | undefined
    const go = async () => {
      const cid = peer.chat_id
      const { data } = await supabase!.rpc('random_sync', { cid, after_id: lastId.current })
      if (stop) return
      if (data?.gone) { setEnded(true); setLines([]); return }
      if (data) {
        const fresh = data.messages as Line[]
        if (fresh.length) {
          lastId.current = fresh[fresh.length - 1].id
          setLines((l) => [...l, ...fresh])
          const paths = fresh.flatMap((m) => (m.image_path ? [m.image_path] : []))
          if (paths.length) {
            call({ action: 'urls', chat_id: cid, paths }).then(({ data: r }) => {
              if (r?.urls) setUrls((u) => ({ ...u, ...r.urls }))
            })
          }
        }
        setIFollow(data.i_follow)
        setFollowsMe(data.follows_me)
        if (data.ended) { setEnded(true); return }
      }
      t = window.setTimeout(go, 2000)
    }
    go()
    return () => { stop = true; window.clearTimeout(t) }
  }, [peer, ended])

  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }) }, [lines, urls, ended])

  async function leave(thenSearch: boolean) {
    const cid = chatRef.current
    if (!cid) return
    if (!ended && !window.confirm('Leave this chat? All its messages and photos will be deleted forever.')) return
    chatRef.current = null
    setPeer(null); setLines([]); setUrls({})
    await supabase!.rpc('random_leave', { cid })
    purge()
    if (thenSearch) setSearching(true)
  }

  function choose(w: Want) {
    setWant(w)
    try { localStorage.setItem('sj-want', w) } catch { /* ignore */ }
  }

  async function keepGender() {
    if (!choice) return
    if (!window.confirm('পরে এটা বদলানো যাবে না। ঠিক আছে?')) return
    const error = await saveGender(me, choice)
    if (error) { setErr(error.message); return }
    getGender(me).then(setGender)
  }

  function cancel() {
    setSearching(false)
    supabase!.rpc('random_cancel').then(() => {})
  }

  async function send() {
    const body = text.trim()
    if (!body || !peer || ended) return
    setText('')
    const { error } = await supabase!.rpc('random_send', { cid: peer.chat_id, body })
    if (error) {
      setErr(error.message)
      setText(body)
      if (/not allowed on Songjog/i.test(error.message)) supabase!.rpc('log_blocked_attempt', { kind: 'text' }).then(() => {})
    }
  }

  async function photo(file?: File) {
    if (!file || !peer || ended) return
    if (!file.type.startsWith('image/')) { setErr('Please choose an image.'); return }
    setBusy(true)
    try {
      const { data, error } = await call({ action: 'photo', chat_id: peer.chat_id, data: await shrink(file) })
      if (error || !data?.ok) {
        const why = data?.reason
        setErr(why === 'unsafe' ? 'This photo is not allowed. Nudity is blocked.'
          : why === 'ended' ? 'This chat has ended.'
          : 'Could not check the photo. Try again later.')
      }
    } catch {
      setErr('Could not process the image.')
    }
    setBusy(false)
  }

  async function follow() {
    if (!peer) return
    const want = !iFollow
    const { error } = await supabase!.rpc('random_follow', { cid: peer.chat_id, want })
    if (error) setErr(error.message)
    else setIFollow(want)
  }

  async function report() {
    if (!peer) return
    const why = window.prompt('Why are you reporting this person? The chat will be kept 7 days for the admin to check.')
    if (!why?.trim()) return
    const { error } = await supabase!.rpc('random_report', { cid: peer.chat_id, why: why.trim() })
    if (error) { setErr(error.message); return }
    setReported(true); setEnded(true)
  }

  async function block() {
    if (!peer || !window.confirm(`Block @${peer.peer_name}? You will not be matched again.`)) return
    const { error } = await supabase!.from('blocks').upsert({ blocker_id: me, blocked_id: peer.peer_id })
    if (error) { setErr(error.message); return }
    const cid = peer.chat_id
    chatRef.current = null
    setPeer(null); setLines([]); setUrls({})
    await supabase!.rpc('random_leave', { cid })
    purge()
  }

  async function unfollow(id: string) {
    await supabase!.rpc('random_unfollow', { who: id })
    loadFollows()
  }

  if (!me) return <div className="grid h-full place-items-center text-silver-300">Loading...</div>

  if (!peer) {
    return (
      <div className="h-full overflow-y-auto bg-navy-950">
        {err && <Notice message={err} onClose={() => setErr('')} />}
        <header className="flex items-center gap-3 border-b border-navy-700 bg-navy-900 p-3">
          <a href="#/chat" aria-label="Back" className="flex h-11 min-w-[44px] shrink-0 items-center justify-center text-2xl text-silver-100">&larr;</a>
          <h1 className="flex-1 font-display text-lg text-gold-200">Random chat</h1>
          <span className="rounded-full bg-emerald-600/20 px-3 py-1 text-xs text-emerald-300">{active} active now</span>
        </header>
        <div className="mx-auto max-w-sm px-6 py-8 text-center">
          <WalkScene searching={searching} found={met !== null} onMet={openMet}
            me={gender ?? 'm'} want={want} peer={met?.peer_gender ?? null} />
          <p className="mt-4 text-silver-100" aria-live="polite">
            {met ? 'কথা বলার মানুষ পাওয়া গেছে!' : searching ? 'Looking for someone...' : 'Talk one-to-one with a random person'}
          </p>
          {met ? null : searching
            ? <button onClick={cancel} className="btn-ghost mt-5 w-full">Cancel</button>
            : gender === null ? (
              <div className="card mt-4">
                <GenderPicker value={choice} onChange={setChoice} />
                <button onClick={keepGender} disabled={!choice} className="btn-gold mt-3 w-full disabled:opacity-40">Save</button>
              </div>
            ) : (
              <>
                <div className="mt-4 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Who to look for">
                  {WANTS.map(([v, label]) => (
                    <button key={v} role="radio" aria-checked={want === v} onClick={() => choose(v)}
                      className={`rounded-2xl border px-1 py-2 text-sm font-semibold ${want === v ? 'border-gold-400 bg-gold-400 text-white' : 'border-navy-700 bg-navy-900 text-gold-200'}`}>
                      {label}
                    </button>
                  ))}
                </div>
                <button onClick={() => { setErr(''); setSearching(true) }} disabled={!gender} className="btn-gold mt-3 w-full disabled:opacity-40">Find someone</button>
              </>
            )}
          <p className="mt-4 text-xs text-silver-500">
            For ages 18 and over. Be respectful. When you leave a chat, its messages and photos are deleted forever
            (a reported chat is kept 7 days for review).
          </p>
          <div className="mt-8 flex justify-center gap-8 text-sm">
            <span><b className="block text-xl text-gold-200">{following.length}</b>Following</span>
            <span><b className="block text-xl text-gold-200">{followers}</b>Followers</span>
          </div>
          <ul className="mt-4 text-left">
            {following.map((p) => (
              <li key={p.id} className="flex items-center gap-3 border-b border-navy-800 py-2">
                <Avatar path={p.avatar} name={p.username} />
                <span className="min-w-0 flex-1 truncate">@{p.username}
                  {pres.online[p.id] && <span className="block text-xs text-emerald-300">Online</span>}
                </span>
                <button onClick={() => unfollow(p.id)} className="text-xs text-silver-500 underline">Unfollow</button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col bg-navy-950">
      {err && <Notice message={err} onClose={() => setErr('')} />}
      <header className="flex items-center gap-2 border-b border-navy-700 bg-navy-900 p-3">
        <button onClick={() => leave(false)} aria-label="Leave chat" className="px-2 text-2xl text-silver-100">&larr;</button>
        <Avatar path={peer.peer_avatar} name={peer.peer_name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{about?.display_name ?? `@${peer.peer_name}`}</span>
          <span className="block truncate text-xs text-silver-500">{followsMe ? 'Follows you' : 'Random chat'}</span>
        </span>
        <button onClick={follow} className={iFollow ? 'rounded-full border border-navy-700 px-3 py-1 text-sm text-silver-300' : 'rounded-full bg-gold-400 px-3 py-1 text-sm font-semibold text-white'}>
          {iFollow ? 'Following' : 'Follow'}
        </button>
      </header>
      <div className="flex justify-end gap-4 border-b border-navy-800 px-4 py-1 text-xs text-silver-500">
        <button onClick={report} disabled={reported} className="underline">{reported ? 'Reported' : 'Report'}</button>
        <button onClick={block} className="underline">Block</button>
      </div>
      <div className="leaf-bg min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {about && (about.bio || about.district || about.interests.length > 0) && (
          <div className="mx-auto max-w-xs rounded-xl bg-navy-900 p-3 text-center text-xs text-silver-300">
            {about.bio && <p className="break-words">{about.bio}</p>}
            <p className="mt-1 text-silver-500">{[about.district, ...about.interests].filter(Boolean).join(' · ')}</p>
          </div>
        )}
        {lines.map((m) => (
          <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] px-3 py-2 ${m.mine ? 'bubble-mine' : 'bubble-other'}`}>
              {m.image_path
                ? urls[m.image_path] ? <img src={urls[m.image_path]} alt="Photo" className="max-h-72 rounded-xl" /> : <span className="text-sm text-silver-500">Loading photo...</span>
                : <p className="whitespace-pre-wrap break-words">{m.body}</p>}
            </div>
          </div>
        ))}
        {ended && <p className="py-3 text-center text-sm text-silver-300">This chat has ended.</p>}
        <div ref={bottom} />
      </div>
      {ended ? (
        <div className="flex gap-3 border-t border-navy-700 p-3">
          <button onClick={() => leave(false)} className="btn-ghost flex-1">Close</button>
          <button onClick={() => leave(true)} className="btn-gold flex-1">Next person</button>
        </div>
      ) : (
        <div className="flex items-center gap-2 border-t border-navy-700 bg-navy-900 p-3">
          <label aria-label="Send photo" className="cursor-pointer px-1 text-2xl">
            {busy ? '\u23F3' : '\u{1F4F7}'}
            <input type="file" accept="image/*" className="hidden" disabled={busy}
              onChange={(e) => { photo(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          <input className="field min-w-0 flex-1" value={text} maxLength={1000} placeholder="Message"
            onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send() }} />
          <button onClick={send} disabled={!text.trim()} className="btn-gold px-4 disabled:opacity-40">Send</button>
          <button onClick={() => leave(true)} className="text-xs text-silver-300 underline">Next</button>
        </div>
      )}
    </div>
  )
}
