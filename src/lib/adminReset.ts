import { supabase } from './supabase'

// An admin who has passed only the email code must not stay signed in.
// This mark survives a reload or the app being closed in the middle of a reset.
const KEY = 'sj-admin-reset'
export const markAdminReset = () => { try { localStorage.setItem(KEY, '1') } catch { /* ignore */ } }
export const clearAdminReset = () => { try { localStorage.removeItem(KEY) } catch { /* ignore */ } }
export const adminResetOpen = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
export async function dropAdminReset() {
  if (!adminResetOpen()) return
  await supabase?.auth.signOut()
  clearAdminReset()
}
