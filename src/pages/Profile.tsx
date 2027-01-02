import { ChangeEvent, useEffect, useState } from 'react'
import Avatar from '../components/Avatar'
import DetailsFields from '../components/DetailsFields'
import { Details, EMPTY, getDetails, saveDetails } from '../lib/profile'
import Notice from '../components/Notice'
import { supabase } from '../lib/supabase'
import { clearCache } from '../lib/offline'
import { outboxClear, outboxCount } from '../lib/outbox'
import { setPresencePrefs, usePresence } from '../lib/presence'
import { useFeatures } from '../lib/features'

// Shrink a photo to at most 256 px before upload (small and fast on mobile data)
async function shrink(file: File, max = 256): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * s)
  c.height = Math.round(bmp.height * s)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error('Could not process the image'))), 'image/jpeg', 0.85))
}

export default function Profile() {
  const pres = usePresence()
  const fx = useFeatures()
  const f = (k: string) => fx[k] !== false
  const [uid, setUid] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState<string | null>(null)
  const [admin, setAdmin] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [details, setDetails] = useState<Details>(EMPTY)
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState(false)
  const [anns, setAnns] = useState<{ id: string; body: string; created_at: string }[]>([])

  useEffect(() => {
    const sb = supabase
    if (!sb) { window.location.hash = '/login'; return }
    ;(async () => {
      const { data } = await sb.auth.getUser()
      if (!data.user) { window.location.hash = '/login'; return }
      setUid(data.user.id)
      const { data: p } = await sb.from('profiles').select('username, avatar_path').eq('id', data.user.id).maybeSingle()
      if (!p) { window.location.hash = '/onboarding'; return }
      setName(p.username); setAvatar(p.avatar_path)
      // The '@songjog.example.com' addresses are not real email addresses
      setEmail(data.user.email?.endsWith('@songjog.example.com') ? '' : (data.user.email ?? ''))
      const mine = (await getDetails([data.user.id]))[data.user.id]
      if (mine) setDetails(mine)
      const { data: a } = await sb.rpc('am_i_admin')
      setAdmin(a === true)
      const { data: an } = await sb.from('announcements').select('id, body, created_at').order('created_at', { ascending: false }).limit(10)
      setAnns((an ?? []) as any[])
    })()
  }, [])

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f || !supabase || !uid) return
    if (!f.type.startsWith('image/')) { setMsg('Please choose an image.'); return }
    setBusy(true); setMsg('')
    try {
      const blob = await shrink(f)
      const path = `${uid}/${crypto.randomUUID()}.jpg`
      const up = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg' })
      if (up.error) throw up.error
      const { error } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', uid)
      if (error) throw error
      if (avatar) await supabase.storage.from('avatars').remove([avatar])
      setAvatar(path)
    } catch (er: any) { setMsg(er?.message ?? String(er)) }
    setBusy(false)
  }

  async function saveMine() {
    if (!uid) return
    if (!details.display_name.trim()) { setMsg('Please write your name.'); return }
    setBusy(true); setMsg(''); setSaved(false)
    const { error } = await saveDetails(uid, details)
    setBusy(false)
    if (error) setMsg(error.message)
    else setSaved(true)
  }

  async function copyName() {
    try {
      await navigator.clipboard.writeText(name)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch { window.prompt('Copy your username', name) }
  }

  async function shareName() {
    const text = `Chat with me on Songjog. My username: ${name}`
    if (!navigator.share) { await copyName(); return }
    try { await navigator.share({ title: 'Songjog', text }) } catch { /* closed by the user */ }
  }

  async function removePhoto() {
    if (!supabase || !uid || !avatar) return
    setBusy(true)
    await supabase.from('profiles').update({ avatar_path: null }).eq('id', uid)
    await supabase.storage.from('avatars').remove([avatar])
    setAvatar(null); setBusy(false)
  }

  async function signOut() {
    if ((await outboxCount()) > 0 && !window.confirm('You have unsent messages. If you sign out, they will be deleted. Sign out anyway?')) return
    await supabase?.auth.signOut()
    clearCache()
    await outboxClear()
    window.location.hash = '/'
  }

  async function deleteAccount() {
    if (!supabase) return
    const typed = window.prompt(
      `This permanently deletes your account, your messages and your files for everyone. Type your username (${name}) to confirm.`)
    if (typed !== name) return
    setBusy(true); setMsg('')
    const { error } = await supabase.functions.invoke('cleanup', { body: { action: 'delete_account' } })
    if (error) { setBusy(false); setMsg(error.message); return }
    await supabase.auth.signOut()
    clearCache()
    await outboxClear()
    window.location.hash = '/'
  }

  return (
    <div className="leaf-bg min-h-full">
    <div className="mx-auto max-w-md space-y-4 px-4 pb-8 pt-3">
      <header className="flex items-center gap-2">
        <a href="#/chat" aria-label="Back to chats" className="flex h-11 min-w-[44px] shrink-0 items-center justify-center text-2xl text-gold-200">&larr;</a>
        <h1 className="text-xl font-bold tracking-tight">Profile</h1>
      </header>

      <section className="card relative overflow-hidden !p-0 text-center">
        <div className="h-24 bg-gradient-to-r from-[#8fb0ee] to-gold-400" />
        <div className="-mt-14 flex flex-col items-center gap-2 px-4 pb-4">
          <span className="leaf inline-flex bg-white p-1"><Avatar key={avatar ?? 'none'} path={avatar} name={name || '?'} size={104} /></span>
          <p className="max-w-full break-words text-2xl font-bold">{details.display_name || name}</p>
          {email && <p className="max-w-full break-all text-xs text-silver-500">{email} (only you can see this)</p>}
          {f('profile_photo') && (
            <div className="mt-1 flex gap-3">
              <label className="btn-gold cursor-pointer px-4 py-2 text-sm">
                {avatar ? 'Change photo' : 'Add photo'}
                <input type="file" accept="image/*" className="hidden" onChange={pick} disabled={busy} />
              </label>
              {avatar && <button onClick={removePhoto} disabled={busy} className="btn-ghost px-4 py-2 text-sm">Remove</button>}
            </div>
          )}
          <p className="text-xs text-silver-500">Your photo is visible to other signed-in users.</p>
        </div>
      </section>

      <section className="card" aria-label="Your username">
        <p className="text-xs font-semibold uppercase tracking-wider text-silver-500">Username</p>
        <p className="mt-1 select-all break-all text-2xl font-bold text-gold-200">@{name}</p>
        <p className="mt-2 text-sm">ইউজারনেম দিলে বন্ধু আপনাকে খুঁজে চ্যাট করতে পারবে।</p>
        <p className="mt-1 text-xs text-silver-500">Give your username to a friend. They search it in Chats and can message you.</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <button onClick={copyName} disabled={!name} className="btn-ghost px-3 py-2 text-sm">{copied ? 'Copied' : 'Copy'}</button>
          <button onClick={shareName} disabled={!name} className="btn-gold px-3 py-2 text-sm">Share</button>
        </div>
      </section>
      {msg && <Notice message={msg} onClose={() => setMsg('')} />}

      <section className="card">
        <h2 className="mb-3 text-lg font-semibold">About you</h2>
        <DetailsFields value={details} onChange={(d) => { setDetails(d); setSaved(false) }} />
        <button onClick={saveMine} disabled={busy} className="btn-gold mt-4 w-full">{saved ? 'Saved' : 'Save'}</button>
      </section>

      {f('online') && (
      <div className="card space-y-2 text-sm">
        <h2 className="text-lg font-semibold">Privacy</h2>
        <label className="flex items-center gap-3 rounded-2xl bg-navy-950 p-3">
          <input type="checkbox" checked={pres.showOnline} onChange={(e) => setPresencePrefs({ showOnline: e.target.checked })} />
          Show when I am online
        </label>
        <label className="flex items-center gap-3 rounded-2xl bg-navy-950 p-3">
          <input type="checkbox" checked={pres.showLast} onChange={(e) => setPresencePrefs({ showLast: e.target.checked })} />
          Show my last seen
        </label>
        <p className="text-xs text-silver-500">If you turn these off, you also cannot see other people's status.</p>
      </div>
      )}

      {anns.length > 0 && (
        <div className="card">
          <h2 className="text-lg font-semibold">Updates</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {anns.map((a) => (
              <li key={a.id} className="rounded-2xl bg-navy-950 p-3">
                <p className="text-xs text-silver-500">{new Date(a.created_at).toLocaleDateString()}</p>
                <p className="mt-1 whitespace-pre-wrap break-words">{a.body}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card space-y-3 text-sm">
        <p className="text-silver-300">
          Tip: inside a chat, open the menu and choose "Rename this person" to give someone a name only you can see.
          Double-tap a message for a quick heart.
        </p>
        {admin && <a href="#/admin" className="btn-ghost w-full">Admin panel</a>}
        <a href="#/privacy" className="block text-center text-silver-300 underline">Privacy policy</a>
        <a href="#/terms" className="block text-center text-silver-300 underline">Terms of service</a>
        <button onClick={signOut} className="btn-ghost w-full">Sign out</button>
        <button onClick={deleteAccount} disabled={busy} className="w-full rounded-2xl border border-red-400/60 px-6 py-3 font-semibold text-red-300">
          Delete my account
        </button>
      </div>
    </div>
    </div>
  )
}
