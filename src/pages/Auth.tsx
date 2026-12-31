import { FormEvent, useEffect, useState } from 'react'
import AuthShell from '../components/AuthShell'
import Notice from '../components/Notice'
import { backendConfigured, supabase } from '../lib/supabase'

type Step = 'choose' | 'signin' | 'create' | 'code' | 'forgot' | 'reset'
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

  const go = (s: Step) => { setStep(s); setMsg(''); setCode(''); setPassword('') }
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
    if ((step === 'create' || step === 'reset') && password.length < 8) { setMsg('Use a password of at least 8 characters.'); return }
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
        const { data: s } = await supabase.auth.getSession()
        if (!s.session) {
          const { error } = await supabase.auth.verifyOtp({ email: address, token: code, type: 'recovery' })
          if (error) { setMsg('That code is wrong or too old.'); return }
        }
        const { error } = await supabase.auth.updateUser({ password })
        if (error) setMsg(error.message)
        else await enter()
      }
    } finally {
      setBusy(false)
    }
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
    forgot: 'Forgot your password?', reset: 'Set a new password',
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
          {!needsCode && (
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
          {(step === 'signin' || step === 'create' || step === 'reset') && (
            <label className="block text-sm">{step === 'reset' ? 'New password' : 'Password'}
              <input className="field mt-1" type="password" required value={password}
                autoComplete={step === 'signin' ? 'current-password' : 'new-password'} onChange={(e) => setPassword(e.target.value)} />
            </label>
          )}
          <button className="sj-primary" disabled={busy}>
            {busy ? 'Please wait...' : { signin: 'Sign in', create: 'Create account', code: 'Confirm', forgot: 'Send code', reset: 'Save password' }[step]}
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
