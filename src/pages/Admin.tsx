import { ChangeEvent, useCallback, useEffect, useState } from 'react'
import Logo from '../components/Logo'
import Notice from '../components/Notice'
import RandomAdmin from '../components/RandomAdmin'
import RemoveAccounts from '../components/RemoveAccounts'
import { supabase } from '../lib/supabase'
import { refreshBrand } from '../lib/brand'
import { FEATURES, refreshFeatures, useFeatures } from '../lib/features'

// Crop to a centered square and shrink, so the logo stays undistorted inside its circle
async function squareLogo(file: File, size = 512): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const side = Math.min(bmp.width, bmp.height)
  const c = document.createElement('canvas')
  c.width = size; c.height = size
  c.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not process the image'))), 'image/png'))
}

type Phase = 'loading' | 'denied' | 'enroll' | 'verify' | 'ready'

const DEFAULT_OWNER_INFO = `Songjog অ্যাপের মালিক ও প্রতিষ্ঠাতা: এখলাছুর রহমান মুন্সি (Ekhlasur Rahman Munshi)। তিনি বাংলাদেশের একজন তরুণ উদ্যোক্তা ও শিক্ষার্থী, জন্ম ২০০৭ সালে।
শিক্ষা: বাঁশতলী এস অ্যান্ড ই একাডেমি সরকারি প্রাথমিক বিদ্যালয় থেকে প্রাথমিক শিক্ষা; অলিতলা ফাজিল ডিগ্রি মাদ্রাসা থেকে দাখিল (GPA 4.31) ও আলিম (GPA 4.09); বর্তমানে ফাজিল প্রথম বর্ষে এবং লাকসাম নবাব ফয়েজুন্নেছা সরকারি কলেজে রাষ্ট্রবিজ্ঞানে স্নাতক পর্যায়ে অধ্যয়নরত।
আগ্রহ: রাষ্ট্রবিজ্ঞান, ইসলামি জ্ঞান, প্রযুক্তি, কৃত্রিম বুদ্ধিমত্তা ও উদ্যোক্তা উন্নয়ন।
রাজনীতি: জাকের পার্টির আদর্শ ও সাংগঠনিক কার্যক্রমের সঙ্গে যুক্ত। ভবিষ্যতে কুমিল্লা-৮ (বরুড়া) আসন থেকে জাকের পার্টির প্রার্থী হিসেবে জাতীয় সংসদ নির্বাচনে অংশ নেওয়ার স্বপ্ন লালন করেন।
উদ্যোগ: DamDor (নিত্যপ্রয়োজনীয় পণ্য ও সেবার নির্ভরযোগ্য মূল্য জানার ডিজিটাল প্ল্যাটফর্ম); ZP Digital (জাকের পার্টির ইতিহাস, তথ্য, বই, কমিটি, ঘোষণা ও ভিডিওর বিজ্ঞাপনমুক্ত ডিজিটাল প্ল্যাটফর্ম; স্লোগান: সত্য তরিকার প্রচারে ZP Digital); বিপণি (Biponi) (পণ্য ও ব্যবসাপ্রতিষ্ঠানের ডিজিটাল মার্কেটপ্লেসের পরিকল্পনা); Songjog (ডিজিটাল যোগাযোগ ও মেসেজিং প্ল্যাটফর্ম); ZP.AI ও Master AI Agent (কৃত্রিম বুদ্ধিমত্তাভিত্তিক সেবা ও স্বয়ংক্রিয় কার্যক্রম)।
সৃজনশীলতা: MER Munshi নামের ফেসবুক পেজে মোটিভেশনাল কনটেন্ট তৈরি করেন। আগ্রহ ভিডিও নির্মাণ, গ্রাফিক ডিজাইন, AI কনটেন্ট, বক্তব্য ও ডিজিটাল মিডিয়া।
লক্ষ্য: সফল ও আর্থিকভাবে স্বাবলম্বী উদ্যোক্তা হওয়া, নিজস্ব প্রযুক্তি ও AI প্রতিষ্ঠান গড়া, ইসলামি জ্ঞান ও আদর্শিক জীবন গঠন, দক্ষ বক্তা ও সংগঠক হওয়া, দেশ ও মানুষের কল্যাণে কাজ করা।
জীবনের মূলমন্ত্র: "স্বপ্ন দেখব, জ্ঞান অর্জন করব, পরিশ্রম করব এবং নিজের কর্মের মাধ্যমে দেশ ও মানুষের কল্যাণে অবদান রাখব।"`

export default function Admin() {
  const [phase, setPhase] = useState<Phase>('loading')
  const [factorId, setFactorId] = useState('')
  const [qr, setQr] = useState('')
  const [secret, setSecret] = useState('')
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  const [stats, setStats] = useState<any>(null)
  const [users, setUsers] = useState<any[]>([])
  const [reports, setReports] = useState<any[]>([])
  const [audit, setAudit] = useState<any[]>([])
  const [ret, setRet] = useState('0')
  const [brandName, setBrandName] = useState('')
  const [logoPath, setLogoPath] = useState('')
  const [anns, setAnns] = useState<any[]>([])
  const [annText, setAnnText] = useState('')
  const [welcome, setWelcome] = useState('')
  const [ownerInfo, setOwnerInfo] = useState('')
  const [blocked, setBlocked] = useState('')
  const [adsOn, setAdsOn] = useState(false)
  const [adsId, setAdsId] = useState('')
  const [adStats, setAdStats] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const fx = useFeatures()

  const load = useCallback(async () => {
    const sb = supabase
    if (!sb) return
    const [s, u, r, a] = await Promise.all([
      sb.rpc('admin_stats'), sb.rpc('admin_list_users'), sb.rpc('admin_list_reports'), sb.rpc('admin_audit'),
    ])
    const bad = s.error || u.error || r.error || a.error
    if (bad) { setErr(bad.message); return }
    setStats(s.data); setUsers((u.data ?? []) as any[]); setReports((r.data ?? []) as any[]); setAudit((a.data ?? []) as any[])
    setRet(String((s.data as any)?.retention_days ?? 0))
    const [b, an, w, oi, bw, ac, ast] = await Promise.all([
      sb.rpc('get_branding'),
      sb.from('announcements').select('id, body, created_at').order('created_at', { ascending: false }).limit(20),
      sb.rpc('get_welcome'),
      sb.rpc('admin_get_ai_info'),
      sb.rpc('admin_get_blocked_words'),
      sb.rpc('get_ads_config'),
      sb.rpc('admin_ad_stats'),
    ])
    const br = b.data as any
    if (br) { setBrandName(br.name ?? ''); setLogoPath(br.logo_path ?? '') }
    setAnns((an.data ?? []) as any[])
    setWelcome(typeof w.data === 'string' ? w.data : '')
    setOwnerInfo(typeof oi.data === 'string' && oi.data ? oi.data : DEFAULT_OWNER_INFO)
    setBlocked(typeof bw.data === 'string' ? bw.data : '')
    const cfg = ac.data as { enabled?: boolean; interstitial_id?: string } | null
    setAdsOn(cfg?.enabled === true)
    setAdsId(cfg?.interstitial_id ?? '')
    setAdStats(ast.data ?? null)
    setPhase('ready')
  }, [])

  const init = useCallback(async () => {
    const sb = supabase
    if (!sb) { window.location.hash = '/login'; return }
    const { data: u } = await sb.auth.getUser()
    if (!u.user) { window.location.hash = '/login'; return }
    const { data: isAdmin } = await sb.rpc('am_i_admin')
    if (isAdmin !== true) { setPhase('denied'); return }
    const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel()
    if (aal?.currentLevel === 'aal2') { await load(); return }
    const { data: f } = await sb.auth.mfa.listFactors()
    const verified = f?.totp?.find((x) => x.status === 'verified')
    if (verified) { setFactorId(verified.id); setPhase('verify'); return }
    // First time: set up an authenticator app
    for (const x of f?.all ?? []) if (x.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: x.id })
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Munshi Admin' })
    if (error || !data) { setErr(error?.message ?? 'Could not start two-step setup'); setPhase('enroll'); return }
    setFactorId(data.id); setQr(data.totp.qr_code); setSecret(data.totp.secret); setPhase('enroll')
  }, [load])

  useEffect(() => { init() }, [init])

  async function verify() {
    setErr('')
    const { error } = await supabase!.auth.mfa.challengeAndVerify({ factorId, code: code.trim() })
    if (error) { setErr(error.message); return }
    setCode('')
    await init()
  }

  async function saveRet() {
    const days = Number(ret)
    if (days > 0 && !window.confirm(
      `Messages older than ${days} days will be permanently deleted for everyone, from the database and file storage. Continue?`)) return
    const { error } = await supabase!.rpc('admin_set_retention', { days })
    setNote(error ? error.message : 'Saved.')
    if (!error) load()
  }

  async function runNow() {
    if (!window.confirm('Run the cleanup now? Old messages will be deleted permanently.')) return
    setNote('Running...')
    const { data, error } = await supabase!.functions.invoke('cleanup', { body: { action: 'run_retention' } })
    if (error) { setNote(error.message); return }
    setNote(data?.skipped ? 'Automatic deletion is off.' : `Deleted ${data?.deleted ?? 0} messages and ${data?.files ?? 0} files.`)
    load()
  }

  async function toggleFeature(key: string, enabled: boolean) {
    const { error } = await supabase!.rpc('admin_set_feature', { feature: key, enabled })
    setNote(error ? error.message : 'Saved. Users see the change the next time they open the app.')
    if (!error) refreshFeatures(true)
  }

  // Sends one tiny question to Gemini and shows exactly what happened
  async function testAi() {
    setNote('Testing the AI...')
    const { data, error } = await supabase!.functions.invoke('gemini-chat', {
      body: { messages: [{ role: 'user', text: 'Reply with the single word OK.' }] },
    })
    if (data?.error) { setNote('AI test failed: ' + String(data.error)); return }
    if (error) {
      let m = error.message
      const ctx = (error as unknown as { context?: { json?: () => Promise<{ error?: string }> } }).context
      if (ctx?.json) { try { const j = await ctx.json(); if (j?.error) m = j.error } catch { /* keep */ } }
      setNote('AI test failed: ' + m)
      return
    }
    setNote('AI test worked: ' + String(data?.reply ?? '').slice(0, 80) + (data?.model ? ` [${data.model}]` : ''))
  }

  async function saveName() {
    const { error } = await supabase!.rpc('admin_set_branding', { new_name: brandName, new_logo: null })
    setNote(error ? error.message : 'Name saved. Everyone sees it the next time the app opens.')
    if (!error) refreshBrand(true)
  }

  async function pickLogo(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    const sb = supabase
    if (!f || !sb) return
    if (!f.type.startsWith('image/')) { setNote('Please choose an image.'); return }
    setBusy(true); setNote('')
    try {
      const blob = await squareLogo(f)
      const path = `${crypto.randomUUID()}.png`
      const up = await sb.storage.from('branding').upload(path, blob, { contentType: 'image/png' })
      if (up.error) throw up.error
      const { error } = await sb.rpc('admin_set_branding', { new_name: brandName, new_logo: path })
      if (error) throw error
      if (logoPath) await sb.storage.from('branding').remove([logoPath])
      setLogoPath(path)
      await refreshBrand(true)
      setNote('Logo changed. Everyone sees it the next time the app opens.')
    } catch (er: any) { setNote(er?.message ?? String(er)) }
    setBusy(false)
  }

  async function resetLogo() {
    const sb = supabase
    if (!sb || !window.confirm('Go back to the original logo?')) return
    const { error } = await sb.rpc('admin_set_branding', { new_name: brandName, new_logo: '' })
    if (error) { setNote(error.message); return }
    if (logoPath) await sb.storage.from('branding').remove([logoPath])
    setLogoPath('')
    await refreshBrand(true)
    setNote('Original logo restored.')
  }

  async function saveWelcome(txt: string) {
    const { error } = await supabase!.rpc('admin_set_welcome', { txt })
    setNote(error ? error.message : txt ? 'Welcome message saved.' : 'Welcome message reset to the default.')
    if (!error) load()
  }

  async function saveBlocked() {
    const { error } = await supabase!.rpc('admin_set_blocked_words', { txt: blocked })
    setNote(error ? error.message : 'Blocked words saved. They work at once, for everyone.')
  }

  async function saveAds() {
    const { error } = await supabase!.rpc('admin_set_ads', { enabled: adsOn, interstitial_id: adsId.trim() })
    setNote(error ? error.message : 'Ad settings saved. They apply in the Android app.')
  }

  async function saveOwner() {
    const { error } = await supabase!.rpc('admin_set_ai_info', { txt: ownerInfo })
    setNote(error ? error.message : 'Saved. GCM AI will use this when someone asks about the owner.')
  }

  async function postAnn() {
    if (!window.confirm('Send this message to ALL users?')) return
    const { error } = await supabase!.rpc('admin_post_announcement', { msg: annText })
    if (error) { setNote(error.message); return }
    setAnnText(''); setNote('Sent to all users.'); load()
  }

  async function delAnn(id: string) {
    if (!window.confirm('Delete this announcement for everyone?')) return
    const { error } = await supabase!.rpc('admin_delete_announcement', { aid: id })
    if (error) setNote(error.message); else load()
  }

  async function suspend(id: string, flag: boolean) {
    const { error } = await supabase!.rpc('admin_set_suspended', { target: id, flag })
    if (error) setNote(error.message); else load()
  }

  async function setReport(id: string, status: string) {
    const { error } = await supabase!.rpc('admin_set_report_status', { rid: id, new_status: status })
    if (error) setNote(error.message); else load()
  }

  const shell = (children: React.ReactNode) => (
    <div className="mx-auto min-h-full max-w-2xl px-4 py-6">
      <div className="flex items-center gap-3">
        <Logo size={44} />
        <h1 className="flex-1 font-display text-2xl text-gold-200">Admin</h1>
        <a href="#/chat" className="text-sm text-gold-200 underline">Back to chats</a>
      </div>
      {err && <div className="mt-3"><Notice message={err} /></div>}
      {children}
    </div>
  )

  if (phase === 'loading') return shell(<p className="mt-6 text-silver-300">Loading...</p>)
  if (phase === 'denied') return shell(<p className="mt-6 text-silver-300">You do not have access to this page.</p>)

  if (phase === 'enroll' || phase === 'verify') {
    return shell(
      <div className="mt-6 space-y-3">
        <h2 className="text-lg text-gold-200">Two-step verification</h2>
        {phase === 'enroll' ? (
          <>
            <p className="text-sm text-silver-300">
              Install an authenticator app (Google Authenticator, Microsoft Authenticator or Aegis). Choose "Enter a setup key" and type this key, then enter the 6-digit code it shows.
            </p>
            {secret && <p className="break-all rounded-xl bg-navy-900 p-3 font-mono text-sm">{secret}</p>}
            {qr && <img src={qr} alt="QR code" className="mx-auto h-40 w-40 rounded-lg bg-white p-2" />}
          </>
        ) : (
          <p className="text-sm text-silver-300">Enter the 6-digit code from your authenticator app.</p>
        )}
        <input className="field" inputMode="numeric" maxLength={6} value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" />
        <button onClick={verify} disabled={code.length !== 6} className="btn-gold w-full disabled:opacity-40">Verify</button>
      </div>)
  }

  return shell(
    <>
      <p className="mt-2 text-xs text-silver-500">Admins cannot read message text from this panel, except random chats that a user has reported.</p>
      {stats && (
        <div className="mt-4 grid grid-cols-2 gap-3 text-center">
          {[['Users', stats.users], ['Suspended', stats.suspended], ['Chats', stats.conversations],
            ['Messages', stats.messages], ['Open reports', stats.open_reports]].map(([k, v]) => (
            <div key={String(k)} className="rounded-xl bg-navy-900 p-3">
              <p className="text-2xl text-gold-200">{String(v)}</p><p className="text-xs text-silver-300">{k}</p>
            </div>
          ))}
        </div>
      )}

      <h2 className="mt-8 text-lg text-gold-200">Automatic deletion of old messages</h2>
      <p className="text-xs text-silver-500">Applies to every user. Deleted messages and files cannot be recovered.</p>
      <div className="mt-2 space-y-2">
        {[['0', 'Off (keep all messages)'], ['3', 'Delete after 3 days'], ['10', 'Delete after 10 days'], ['30', 'Delete after 1 month']].map(([v, label]) => (
          <label key={v} className="flex items-center gap-3 rounded-xl bg-navy-900 p-3">
            <input type="radio" name="ret" checked={ret === v} onChange={() => setRet(v)} />
            {label}
          </label>
        ))}
      </div>
      <div className="mt-3 flex gap-3">
        <button onClick={saveRet} className="btn-gold flex-1">Save</button>
        <button onClick={runNow} className="btn-ghost flex-1">Run cleanup now</button>
      </div>
      {note && <p className="mt-2 text-sm text-gold-200">{note}</p>}

      <h2 className="mt-8 text-lg text-gold-200">About the owner (GCM AI uses this)</h2>
      <p className="text-xs text-silver-500">When someone asks GCM AI who owns or made Songjog, it answers from this text. Anyone can ask, so write only what you are happy to share publicly. Press Save to start using it.</p>
      <textarea className="field mt-2 h-60" maxLength={4000} value={ownerInfo} onChange={(e) => setOwnerInfo(e.target.value)} />
      <div className="mt-2 flex gap-3">
        <button onClick={saveOwner} disabled={!ownerInfo.trim()} className="btn-gold flex-1 disabled:opacity-40">Save</button>
        <button onClick={() => setOwnerInfo(DEFAULT_OWNER_INFO)} className="btn-ghost flex-1">Use default text</button>
      </div>

      <h2 className="mt-8 text-lg text-gold-200">Blocked words (no sexual content)</h2>
      <p className="text-xs text-silver-500">Messages and usernames with these words are refused by the database. One word per line. English words match whole words, Bengali words match anywhere. Photos are checked separately by AI.</p>
      <textarea className="field mt-2 h-48" maxLength={8000} value={blocked} onChange={(e) => setBlocked(e.target.value)} />
      <button onClick={saveBlocked} className="btn-gold mt-2 w-full">Save blocked words</button>

      <h2 className="mt-8 text-lg text-gold-200">Ads (Android app only)</h2>
      <p className="text-xs text-silver-500">Interstitial ads show only in the Android app, after a chat, when the person is free, and at most once every 30 minutes. Until you enter your own ad unit id, Google's test ads are used. Never click your own real ads.</p>
      <label className="mt-2 flex items-center gap-3 rounded-xl bg-navy-900 p-3">
        <input type="checkbox" checked={adsOn} onChange={(e) => setAdsOn(e.target.checked)} />
        Show ads
      </label>
      <input className="field mt-2" value={adsId} onChange={(e) => setAdsId(e.target.value)} placeholder="Interstitial ad unit id (ca-app-pub-.../...)" />
      <button onClick={saveAds} className="btn-gold mt-2 w-full">Save ad settings</button>
      {adStats && (
        <div className="mt-2 grid grid-cols-2 gap-2 text-center text-xs">
          {(['today', 'month'] as const).map((k) => (
            <div key={k} className="rounded-xl bg-navy-900 p-3">
              <p className="uppercase text-silver-500">{k === 'today' ? 'Today' : 'This month'}</p>
              <p className="text-lg text-gold-200">{adStats[k]?.shown ?? 0} shown</p>
              <p className="text-silver-300">{adStats[k]?.requested ?? 0} asked, {adStats[k]?.failed ?? 0} failed</p>
              <p className="text-silver-300">fill {adStats[k]?.requested ? Math.round((100 * (adStats[k]?.shown ?? 0)) / adStats[k].requested) : 0}%</p>
            </div>
          ))}
        </div>
      )}
      <p className="mt-1 text-xs text-silver-500">These counts come from the app. Real earnings are only in your AdMob account.</p>

      <h2 className="mt-8 text-lg text-gold-200">Features (show or hide for users)</h2>
      <p className="text-xs text-silver-500">Switch a feature off to hide it from everyone's app. Users see the change the next time they open the app. Existing messages and data are not deleted.</p>
      <ul className="mt-2 space-y-2">
        {FEATURES.map((ft) => {
          const on = fx[ft.key] !== false
          return (
            <li key={ft.key} className="flex items-center gap-3 rounded-xl bg-navy-900 p-3">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{ft.label}</span>
                <span className="block text-xs text-silver-500">{ft.desc}</span>
              </span>
              <button role="switch" aria-checked={on} aria-label={ft.label} onClick={() => toggleFeature(ft.key, !on)}
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-emerald-500' : 'bg-navy-700'}`}>
                <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
              </button>
            </li>
          )
        })}
      </ul>
      <button onClick={testAi} className="btn-ghost mt-3 w-full">Test the AI</button>

      <h2 className="mt-8 text-lg text-gold-200">App name and logo</h2>
      <p className="text-xs text-silver-500">Shown everywhere inside the app. A square picture works best; it is shown inside a circle.</p>
      <div className="mt-2 flex items-center gap-3">
        <Logo size={64} />
        <label className="btn-gold cursor-pointer px-4 py-2 text-sm">
          Change logo
          <input type="file" accept="image/*" className="hidden" onChange={pickLogo} disabled={busy} />
        </label>
        {logoPath && <button onClick={resetLogo} className="btn-ghost px-4 py-2 text-sm">Use original</button>}
      </div>
      <input className="field mt-3" value={brandName} maxLength={40} onChange={(e) => setBrandName(e.target.value)} placeholder="App name" />
      <button onClick={saveName} disabled={!brandName.trim()} className="btn-gold mt-2 w-full disabled:opacity-40">Save name</button>
      <p className="mt-1 text-xs text-silver-500">
        The icon and name on phone home screens come from the install file, so they change only after an update and reinstall.
      </p>

      <h2 className="mt-8 text-lg text-gold-200">Welcome message for new users</h2>
      <p className="text-xs text-silver-500">New users get this as the first message in the official chat. It shows the default text until you change it.</p>
      <textarea className="field mt-2 h-28" maxLength={1000} value={welcome} onChange={(e) => setWelcome(e.target.value)} />
      <div className="mt-2 flex gap-3">
        <button onClick={() => saveWelcome(welcome)} disabled={!welcome.trim()} className="btn-gold flex-1 disabled:opacity-40">Save welcome</button>
        <button onClick={() => saveWelcome('')} className="btn-ghost flex-1">Use default</button>
      </div>

      <h2 className="mt-8 text-lg text-gold-200">Message all users</h2>
      <p className="text-xs text-silver-500">Appears as a chat from the app name in everyone's chat list. Good for app updates.</p>
      <textarea className="field mt-2 h-28" maxLength={1000} value={annText} onChange={(e) => setAnnText(e.target.value)} placeholder="Write an update for all users" />
      <button onClick={postAnn} disabled={!annText.trim()} className="btn-gold mt-2 w-full disabled:opacity-40">Send to all users</button>
      <ul className="mt-3 space-y-2 text-sm">
        {anns.map((a) => (
          <li key={a.id} className="rounded-xl bg-navy-900 p-3">
            <p className="text-xs text-silver-500">{new Date(a.created_at).toLocaleString()}</p>
            <p className="mt-1 whitespace-pre-wrap break-words">{a.body}</p>
            <button onClick={() => delAnn(a.id)} className="mt-2 text-xs text-red-300 underline">Delete</button>
          </li>
        ))}
      </ul>

      <RandomAdmin />

      <h2 className="mt-8 text-lg text-gold-200">Reports</h2>
      {reports.length === 0 && <p className="text-sm text-silver-500">No reports.</p>}
      <ul className="space-y-2">
        {reports.map((r) => (
          <li key={r.id} className="rounded-xl bg-navy-900 p-3 text-sm">
            <p><b>@{r.reporter}</b> reported <b>@{r.reported ?? 'deleted user'}</b></p>
            <p className="mt-1 text-silver-300">{r.reason}</p>
            <div className="mt-2 flex gap-2 text-xs">
              {['open', 'reviewing', 'closed'].map((s) => (
                <button key={s} onClick={() => setReport(r.id, s)}
                  className={`rounded-full border px-3 py-1 ${r.status === s ? 'border-gold-400 text-gold-200' : 'border-navy-700 text-silver-300'}`}>{s}</button>
              ))}
            </div>
          </li>
        ))}
      </ul>

      <h2 className="mt-8 text-lg text-gold-200">Users</h2>
      <ul className="space-y-2">
        {users.map((u) => (
          <li key={u.id} className="flex items-center gap-3 rounded-xl bg-navy-900 p-3 text-sm">
            <span className="min-w-0 flex-1">
              <b>@{u.username}</b>{u.suspended && <span className="ml-2 text-red-300">suspended</span>}
              <span className="block text-xs text-silver-500">{new Date(u.created_at).toLocaleDateString()} &middot; {u.message_count} messages</span>
            </span>
            <button onClick={() => suspend(u.id, !u.suspended)}
              className="rounded-full border border-gold-400/60 px-3 py-1 text-xs text-gold-200">
              {u.suspended ? 'Unsuspend' : 'Suspend'}
            </button>
          </li>
        ))}
      </ul>

      <RemoveAccounts onDone={load} />

      <h2 className="mt-8 text-lg text-gold-200">Audit log</h2>
      <ul className="mb-10 space-y-1 text-xs text-silver-300">
        {audit.map((a, i) => (
          <li key={i} className="rounded-lg bg-navy-900 p-2">
            {new Date(a.created_at).toLocaleString()} &middot; {a.admin} &middot; {a.action}{a.target ? ` ${String(a.target).slice(0, 8)}` : ''}
            {a.details ? ` ${JSON.stringify(a.details)}` : ''}
          </li>
        ))}
      </ul>
    </>)
}
