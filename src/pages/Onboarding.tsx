import { ChangeEvent, useEffect, useState } from 'react'
import AuthShell from '../components/AuthShell'
import DetailsFields from '../components/DetailsFields'
import GenderPicker from '../components/GenderPicker'
import Notice from '../components/Notice'
import { Details, EMPTY, Gender, saveDetails, saveGender } from '../lib/profile'
import { supabase } from '../lib/supabase'

const VALID = /^[a-z0-9_]{3,20}$/

// Square photo, small and quick to upload
async function square(file: File): Promise<Blob> {
  const img = await createImageBitmap(file)
  const side = Math.min(img.width, img.height)
  const c = document.createElement('canvas')
  c.width = c.height = Math.min(256, side)
  c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, c.width, c.height)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('image'))), 'image/jpeg', 0.85))
}

export default function Onboarding() {
  const [uid, setUid] = useState('')
  const [details, setDetails] = useState<Details>(EMPTY)
  const [name, setName] = useState('')
  const [gender, setGender] = useState<Gender | null>(null)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [preview, setPreview] = useState('')
  const [agree, setAgree] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) { window.location.replace('#/login'); return }
      const { data: p } = await supabase!.from('profiles').select('id').eq('id', data.user.id).maybeSingle()
      if (p) { window.location.replace('#/chat'); return }
      setUid(data.user.id)
      // Google tells us the name; the person can change it
      const full = String(data.user.user_metadata?.full_name ?? '').slice(0, 40)
      setDetails((d) => ({ ...d, display_name: d.display_name || full }))
    })
  }, [])

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const b = await square(f)
      setPhoto(b)
      setPreview(URL.createObjectURL(b))
    } catch { setMsg('Please choose an image.') }
  }

  const ok = Boolean(uid) && details.display_name.trim().length > 0 && VALID.test(name) && gender !== null && agree

  async function save() {
    if (!supabase || !ok) return
    setBusy(true); setMsg('')
    // first, so that no account is made without it
    const noGender = await saveGender(uid, gender!)
    if (noGender) { setBusy(false); setMsg(noGender.message); return }
    const { error } = await supabase.from('profiles').insert({ id: uid, username: name })
    if (error) {
      setBusy(false)
      setMsg(error.code === '23505' ? 'That username is already taken. Try another.' : error.message)
      return
    }
    const saved = await saveDetails(uid, details)
    if (photo) {
      const path = `${uid}/${crypto.randomUUID()}.jpg`
      const up = await supabase.storage.from('avatars').upload(path, photo, { contentType: 'image/jpeg' })
      if (!up.error) await supabase.from('profiles').update({ avatar_path: path }).eq('id', uid)
    }
    if (saved.error) window.alert('Your account is ready, but your name could not be saved. Add it again on your Profile page.')
    window.location.replace('#/chat')
  }

  return (
    <AuthShell>
      <h1>Set up your profile</h1>
      <label className="mx-auto mt-5 grid h-24 w-24 cursor-pointer place-items-center overflow-hidden rounded-full border-2 border-dashed border-[#8fb0ee] bg-[#f5f8ff] text-sm text-[#3566c4]">
        {preview ? <img src={preview} alt="Your photo" className="h-full w-full object-cover" /> : 'Add photo'}
        <input type="file" accept="image/*" className="hidden" onChange={pick} />
      </label>
      <div className="mt-5"><DetailsFields value={details} onChange={setDetails} /></div>
      <div className="mt-4 text-left"><GenderPicker value={gender} onChange={setGender} /></div>
      <label className="mt-4 block text-left text-sm">Username <span className="block text-xs text-[#3566c4]">ইউজারনেম দিলে বন্ধু আপনাকে খুঁজে চ্যাট করতে পারবে।</span>
        <input className="field mt-1" value={name} autoCapitalize="none" autoCorrect="off" maxLength={20}
          onChange={(e) => setName(e.target.value.toLowerCase())} placeholder="e.g. night_owl_42" />
      </label>
      {name && !VALID.test(name) && <p className="mt-1 text-left text-xs text-[#9a6a00]">3 to 20 characters: small letters, numbers, underscore.</p>}
      <label className="mt-4 flex items-start gap-2 text-left text-sm">
        <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>I am 18 or older and I will be respectful to others.</span>
      </label>
      {msg && <Notice message={msg} onClose={() => setMsg('')} />}
      <button onClick={save} disabled={!ok || busy} className="sj-primary mt-5">{busy ? 'Please wait...' : 'Start chatting'}</button>
      <p className="mt-3 text-xs text-[#8a95ae]">Your name, photo, bio, district and interests can be seen by other users. Your email cannot.</p>
    </AuthShell>
  )
}
