import { useEffect, useState } from 'react'
import Landing from './pages/Landing'
import Auth from './pages/Auth'
import Onboarding from './pages/Onboarding'
import ChatShell from './pages/ChatShell'
import Profile from './pages/Profile'
import Admin from './pages/Admin'
import Legal from './pages/Legal'
import Random from './pages/Random'
import NotifyBar from './components/NotifyBar'
import Splash from './components/Splash'
import { supabase } from './lib/supabase'
import { adminResetOpen, dropAdminReset } from './lib/adminReset'
import { startPresence, stopPresence } from './lib/presence'
import { readCache } from './lib/offline'

// Simple hash routing keeps the project dependency-free for now.
const route = () => window.location.hash.replace(/^#/, '') || '/'
// The intro video plays only the first time on a phone; after that the app opens straight away
const INTRO = 'sj-intro-seen'
let wantIntro = false
try { wantIntro = !localStorage.getItem(INTRO) } catch { /* no storage: skip the intro */ }
// Someone with saved chats goes straight to them, without waiting for the network
if (route() === '/' && readCache() && !adminResetOpen() && !window.location.search) window.location.replace('#/chat')

export default function App() {
  const [path, setPath] = useState(route())
  const [splash, setSplash] = useState(wantIntro)
  useEffect(() => {
    const on = () => setPath(route())
    window.addEventListener('hashchange', on)
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
    // Google sign-in failed: show the reason on the login page
    if (window.location.search.includes('error_description=')) window.location.hash = '/login'
    // Already signed in? Skip the landing and login pages and open the chat.
    if (adminResetOpen()) dropAdminReset() // an admin reset was left half done
    else if (supabase && ['/', '/login'].includes(route())) {
      supabase.auth.getSession().then(({ data }) => {
        if (data.session) window.location.replace('#/chat')
      })
    }
    return () => window.removeEventListener('hashchange', on)
  }, [])

  // Online status runs on every page while someone is signed in
  useEffect(() => {
    const sb = supabase
    if (!sb) return
    sb.auth.getSession().then(({ data }) => { if (data.session) startPresence(data.session.user.id) })
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => { if (session) startPresence(session.user.id); else stopPresence() }, 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  let view
  if (path === '/login') view = <Auth mode="login" />
  else if (path === '/signup') view = <Auth mode="signup" />
  else if (path.startsWith('/auth')) view = <Auth mode="login" />
  else if (path === '/onboarding') view = <Onboarding />
  else if (path === '/profile') view = <Profile />
  else if (path === '/admin') view = <Admin />
  else if (path === '/privacy') view = <Legal kind="privacy" />
  else if (path === '/terms') view = <Legal kind="terms" />
  else if (path === '/random') view = <Random />
  else if (path === '/chat') {
    view = (
      <div className="flex h-full flex-col">
        <NotifyBar />
        <div className="min-h-0 flex-1"><ChatShell /></div>
      </div>
    )
  } else view = <Landing />

  return (
    <>
      {view}
      {splash && <Splash onDone={() => { wantIntro = false; try { localStorage.setItem(INTRO, '1') } catch { /* ignore */ } setSplash(false) }} />}
    </>
  )
}
