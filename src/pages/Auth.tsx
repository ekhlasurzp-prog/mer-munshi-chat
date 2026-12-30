import { FormEvent, useState } from 'react'
import Logo from '../components/Logo'
import Notice from '../components/Notice'
import StatusBanner from '../components/StatusBanner'
import { backendConfigured, supabase } from '../lib/supabase'

export default function Auth({ mode }: { mode: 'login' | 'signup' }) {
  const signup = mode === 'signup'
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setMsg('')
    if (!backendConfigured || !supabase) {
      setMsg('Backend not connected yet. Account creation and sign-in will work after Phase 3.')
      return
    }
    const id = name.trim().toLowerCase()
    if (signup && !/^[a-z0-9_]{3,20}$/.test(id)) { setMsg('Username: 3 to 20 characters, only small letters, numbers and underscore.'); return }
    if (signup && password.length < 8) { setMsg('Use a password of at least 8 characters.'); return }
    setBusy(true)
    if (signup) {
      const { data, error } = await supabase.functions.invoke('signup', { body: { username: id, password } })
      if (error || !data?.ok) { setBusy(false); setMsg(data?.error ?? 'Could not create the account. Try again later.'); return }
    }
    // The main admins still sign in with their email; everyone else with a username
    const email = id.includes('@') ? id : `${id}@songjog.example.com`
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) setMsg(/invalid login/i.test(error.message) ? 'Wrong username or password.' : error.message)
    else window.location.replace('#/chat')
  }

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,#142C63_0%,#050B1E_60%)]">
      <StatusBanner />
      <main className="mx-auto max-w-sm px-6 py-10">
        <a href="#/" className="flex flex-col items-center"><Logo size={110} glow /></a>
        <h1 className="mt-8 text-center font-display text-3xl text-gold-200">
          {signup ? 'Create your account' : 'Welcome back'}
        </h1>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm">Username
            <input className="field mt-1" type="text" autoComplete="username" required autoCapitalize="none" autoCorrect="off"
              value={name} onChange={(e) => setName(e.target.value.toLowerCase())} placeholder="e.g. night_owl_42" />
          </label>
          <label className="block text-sm">Password
            <input className="field mt-1" type="password" required
              autoComplete={signup ? 'new-password' : 'current-password'}
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {signup && (
            <p className="text-xs text-silver-300">
              No email needed. Write your password down: if you forget it, it cannot be recovered.
            </p>
          )}
          {msg && <Notice message={msg} onClose={() => setMsg('')} />}
          <button className="btn-gold w-full" disabled={busy}>{signup ? 'Create account' : 'Sign in'}</button>
        </form>
        <p className="mt-6 text-center text-sm text-silver-300">
          {signup ? 'Already have an account? ' : 'New here? '}
          <a className="text-gold-200 underline" href={signup ? '#/login' : '#/signup'}>
            {signup ? 'Sign in' : 'Create an account'}
          </a>
        </p>
      </main>
    </div>
  )
}
