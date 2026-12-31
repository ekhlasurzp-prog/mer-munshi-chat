import { FormEvent, useEffect, useRef, useState } from 'react'
import AuthShell from '../components/AuthShell'
import Notice from '../components/Notice'
import { backendConfigured, supabase } from '../lib/supabase'
import { clearAdminReset, dropAdminReset, markAdminReset } from '../lib/adminReset'

type Step = 'choose' | 'signin' | 'create' | 'code' | 'forgot' | 'reset' | 'totp' | 'newpass'
const MAX_TRIES = 5
const tooMany = (e: { status?: number; message: string }) => e.status === 429 || /rate limit|too many/i.test(e.message)
const native = () => Boolean((window as any).Capacitor?.isNativePlatform?.())

// Signed in: new people go to the profile form, everyone else to their chats
async function enter() {
  const { data } = await supabase!.auth.getUser()
  if (!data.user) return
  const { data: p, error } = await supabase!.from('profiles').select('id').eq('id', data.user.id).maybeSingle()
  window.location.replace(!p && !error ? '#/onboarding' : '#/chat')
}

export default function Auth({ mode }: { mode: 'login' | 'signup' }) {
  const [step, setStep] = useState<Step>('choose')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(0)
  const [again, setAgain] = useState('') // admin: the new password a second time
  const [totp, setTotp] = useState('')
  const [factor, setFactor] = useState({ id: '', qr: '', secret: '' })
  const emailDone = useRef('') // the address whose email code was accepted in this reset
  const tries = useRef(0)

  // Leaving the page in the middle of an admin reset signs out
  useEffect(() => () => { dropAdminReset() }, [])

  // Coming back from Google
  useEffect(() => {
    if (!supabase) return
    const failed = new URLSearchParams(window.location.search).get('error_description')
    if (failed) setMsg(failed)
    const back = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('code')
    if (!back) return
    setBusy(true)
    supabase.auth.exchangeCodeForSession(back).then(({ error }) => {
      setBusy(false)
      if (error) setMsg('Google sign-in did not finish. Please try again.')
      else enter()
    })
  }, [])

  useEffect(() => {
    if (wait <= 0) return
    const t = window.setTimeout(() => setWait(wait - 1), 1000)
    return () => window.clearTimeout(t)
  }, [wait])

  const go = (s: Step) => {
    if (s !== 'totp' && s !== 'newpass') { dropAdminReset(); emailDone.current = ''; tries.current = 0 }
    setStep(s); setMsg(''); setCode(''); setPassword(''); setAgain(''); setTotp('')
  }
  const clean = () => email.trim().toLowerCase()

  async function google() {
    if (!backendConfigured || !supabase) { setMsg('Backend not connected yet.'); return }
    setMsg('')
    const app = native()
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: app ? 'com.songjog.chat://auth' : window.location.origin + '/',
        skipBrowserRedirect: app,
        queryParams: { prompt: 'select_account' },
      },
    })
    if (error) setMsg(error.message)
    // In the Android app Google opens in the phone's browser and then returns here
    else if (app && data.url) window.location.href = data.url
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setMsg('')
    if (!backendConfigured || !supabase) { setMsg('Backend not connected yet.'); return }
    const address = clean()
    if ((step === 'create' || step === 'reset' || step === 'newpass') && password.length < 8) { setMsg('Use a password of at least 8 characters.'); return }
    if (step === 'newpass' && password !== again) { setMsg('The two passwords are not the same.'); return }
    setBusy(true)
    try {
      if (step === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email: address, password })
        if (!error) await enter()
        else if (/not confirmed/i.test(error.message)) {
          await supabase.auth.resend({ type: 'signup', email: address })
          setStep('code'); setWait(60)
        } else setMsg(/invalid login/i.test(error.message) ? 'Wrong email or password.' : error.message)
      } else if (step === 'create') {
        const { data, error } = await supabase.auth.signUp({ email: address, password })
        if (error) setMsg(error.message)
        else if (data.session) await enter()
        else if (data.user?.identities?.length === 0) setMsg('This email already has an account. Sign in, or use "Forgot your password?".')
        else { setStep('code'); setCode(''); setWait(60) }
      } else if (step === 'code') {
        const { error } = await supabase.auth.verifyOtp({ email: address, token: code, type: 'signup' })
        if (error) setMsg('That code is wrong or too old.')
        else await enter()
      } else if (step === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(address)
        if (error) setMsg(error.message)
        else { go('reset'); setWait(60) }
      } else if (step === 'reset') {
        if (emailDone.current !== address) {
          const { error } = await supabase.auth.verifyOtp({ email: address, token: code, type: 'recovery' })
          if (error) { setMsg(tooMany(error) ? 'Too many attempts. Wait a few minutes.' : 'That email code is wrong or has expired.'); return }
          emailDone.current = address
        }
        // The server says who is an admin; nothing here is decided by the email address
        const [role, aal] = await Promise.all([supabase.rpc('am_i_admin'), supabase.auth.mfa.getAuthenticatorAssuranceLevel()])
        if (role.error || aal.error) { setMsg('Could not check the account. Please try again.'); return }
        if (role.data === true || aal.data?.nextLevel === 'aal2') { await askTotp(); return }
        const { error } = await supabase.auth.updateUser({ password })
        if (error) setMsg(error.message)
        else await enter()
      } else if (step === 'totp') {
        await checkTotp()
      } else if (step === 'newpass') {
        const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
        if (aal?.currentLevel !== 'aal2') { go('forgot'); setMsg('Please verify again.'); return }
        const { error } = await supabase.auth.updateUser({ password })
        if (error) { setMsg(error.message); return }
        await supabase.auth.signOut()
        clearAdminReset()
        go('signin')
        setMsg('Password changed. Sign in with your new password.')
      }
    } finally {
      setBusy(false)
    }
  }

  // Admins: authenticator code (set up first if they have none)
  async function askTotp() {
    markAdminReset()
    const mfa = supabase!.auth.mfa
    const { data: list, error } = await mfa.listFactors()
    if (error) { setMsg(error.message); return }
    const ready = list.totp.find((x) => x.status === 'verified')
    if (ready) setFactor({ id: ready.id, qr: '', secret: '' })
    else {
      for (const x of list.all) if (x.status !== 'verified') await mfa.unenroll({ factorId: x.id })
      const made = await mfa.enroll({ factorType: 'totp', friendlyName: 'Munshi Admin' })
      if (made.error) { setMsg(made.error.message); return }
      setFactor({ id: made.data.id, qr: made.data.totp.qr_code, secret: made.data.totp.secret })
    }
    go('totp')
  }

  async function checkTotp() {
    const mfa = supabase!.auth.mfa
    const ch = await mfa.challenge({ factorId: factor.id })
    const done = ch.error ? ch : await mfa.verify({ factorId: factor.id, challengeId: ch.data.id, code: totp })
    if (done.error) {
      if (tooMany(done.error)) { setMsg('Too many attempts. Wait a few minutes.'); return }
      tries.current += 1
      setTotp('')
      if (tries.current >= MAX_TRIES) { go('choose'); setMsg('Too many wrong authenticator codes. Start again later.'); return }
      setMsg('Wrong or expired authenticator code. Use the newest 6 digits.')
      return
    }
    const { data: aal } = await mfa.getAuthenticatorAssuranceLevel()
    if (aal?.currentLevel !== 'aal2') { setMsg('Verification did not finish. Please try again.'); return }
    go('newpass')
  }

  async function resend() {
    if (!supabase || wait > 0) return
    setWait(60)
    const { error } = step === 'reset'
      ? await supabase.auth.resetPasswordForEmail(clean())
      : await supabase.auth.resend({ type: 'signup', email: clean() })
    setMsg(error ? error.message : 'A new code was sent.')
  }

  const title = {
    choose: mode === 'signup' ? 'Join Songjog' : 'Login or Sign Up',
    signin: 'Sign in with email', create: 'Create your account', code: 'Check your email',
    forgot: 'Forgot your password?', reset: 'Set a new password', totp: 'Authenticator code', newpass: 'New admin password',
  }[step]
  const needsCode = step === 'code' || step === 'reset'

  return (
    <AuthShell>
      <h1>{title}</h1>
      {msg && <Notice message={msg} onClose={() => setMsg('')} />}
      {step === 'choose' ? (
        <div className="mt-6">
          <button onClick={google} disabled={busy} className="sj-primary">Continue with Google</button>
          <div className="sj-or">OR</div>
          <button onClick={() => go(mode === 'signup' ? 'create' : 'signin')} className="sj-outline">Continue with Email</button>
          <p className="mt-6 text-sm text-[#5a6785]">Your name is shown. Your email stays hidden.</p>
          <p className="mt-3 text-xs text-[#8a95ae]">
            By continuing you confirm that you are 18 or older and accept the <a className="sj-link" href="#/terms">Terms</a> and{' '}
            <a className="sj-link" href="#/privacy">Privacy Policy</a>.
          </p>
          <button onClick={() => go('forgot')} className="sj-link mt-4 text-sm">Forgot your password?</button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-5 space-y-4 text-left">
          {needsCode && <p className="text-center text-sm text-[#5a6785]">We sent a code to <b>{clean()}</b>. Look in Spam too.</p>}
          {step === 'totp' && (
            <>
              {factor.secret ? (
                <div className="space-y-2 text-center text-sm">
                  <p>Admin accounts need an authenticator app. Add this key in Google Authenticator ("Enter a setup key"), then type the 6-digit code.</p>
                  <p className="select-all break-all rounded-xl bg-[#f5f8ff] p-3 font-mono">{factor.secret}</p>
                  {factor.qr && <img src={factor.qr} alt="QR code for the authenticator app" className="mx-auto h-36 w-36" />}
                </div>
              ) : <p className="text-center text-sm text-[#5a6785]">Open Google Authenticator and type the 6-digit code.</p>}
              <input className="field text-center text-2xl tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code" aria-label="Authenticator code"
                required minLength={6} maxLength={6} value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))} />
            </>
          )}
          {!needsCode && step !== 'totp' && step !== 'newpass' && (
            <label className="block text-sm">Email
              <input className="field mt-1" type="email" required autoComplete="email" value={email}
                onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </label>
          )}
          {needsCode && (
            <label className="block text-sm">Code from the email
              <input className="field mt-1 text-center text-2xl tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code"
                required minLength={6} maxLength={10} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            </label>
          )}
          {(step === 'signin' || step === 'create' || step === 'reset' || step === 'newpass') && (
            <label className="block text-sm">{step === 'reset' || step === 'newpass' ? 'New password' : 'Password'}
              <input className="field mt-1" type="password" required value={password}
                autoComplete={step === 'signin' ? 'current-password' : 'new-password'} onChange={(e) => setPassword(e.target.value)} />
            </label>
          )}
          {step === 'newpass' && (
            <label className="block text-sm">Confirm password
              <input className="field mt-1" type="password" required autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
            </label>
          )}
          {needsCode && <p className="text-center text-xs text-[#8a95ae]">The email can take a few minutes. Only the newest code works.</p>}
          <button className="sj-primary" disabled={busy}>
            {busy ? 'Please wait...' : { signin: 'Sign in', create: 'Create account', code: 'Confirm', forgot: 'Send code', reset: 'Save password', totp: 'Verify', newpass: 'Save password' }[step]}
          </button>
          <p className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
            {step === 'signin' && <><button type="button" className="sj-link" onClick={() => go('create')}>Create an account</button>
              <button type="button" className="sj-link" onClick={() => go('forgot')}>Forgot your password?</button></>}
            {step === 'create' && <button type="button" className="sj-link" onClick={() => go('signin')}>I already have an account</button>}
            {needsCode && <button type="button" className="sj-link" disabled={wait > 0} onClick={resend}>{wait > 0 ? `Send again in ${wait}s` : 'Send the code again'}</button>}
            <button type="button" className="sj-link" onClick={() => go('choose')}>Back</button>
          </p>
        </form>
      )}
    </AuthShell>
  )
}
