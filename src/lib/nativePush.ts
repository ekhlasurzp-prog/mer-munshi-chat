// Notifications for the Android app (Firebase). On the website nothing here runs.
import { supabase } from './supabase'

type Push = {
  checkPermissions: () => Promise<{ receive: string }>
  requestPermissions: () => Promise<{ receive: string }>
  register: () => Promise<void>
  unregister: () => Promise<void>
  createChannel: (c: Record<string, unknown>) => Promise<void>
  addListener: (name: string, fn: (data: any) => void) => unknown
}
type Cap = { Plugins?: { PushNotifications?: Push } }

const plugin = () => (window as unknown as { Capacitor?: Cap }).Capacitor?.Plugins?.PushNotifications
let listening = false

// Returns a message to show the person, or '' when all is well
export async function startNativePush(): Promise<string> {
  const push = plugin()
  const sb = supabase
  if (!push || !sb) return ''
  const { data } = await sb.auth.getSession()
  if (!data.session) return ''

  if (!listening) {
    listening = true
    push.addListener('registration', (t: { value: string }) => {
      sb.rpc('save_fcm_token', { p_token: t.value }).then(({ error }) => { if (error) console.error(error.message) })
    })
    push.addListener('registrationError', (e) => console.error('Push registration failed', e))
    push.addListener('pushNotificationActionPerformed', () => { window.location.hash = '/chat' })
    // After sign-out this phone must stop getting the old account's notifications
    sb.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') push.unregister().catch(() => {}) })
  }

  let perm = (await push.checkPermissions()).receive
  if (perm !== 'granted' && perm !== 'denied') perm = (await push.requestPermissions()).receive
  if (perm !== 'granted') return 'Notifications are off. Turn them on in the phone settings for this app.'
  await push.createChannel({ id: 'messages_tone', name: 'Messages', sound: 'message_tone.m4a', importance: 5, visibility: 0, vibration: true })
  await push.register()
  return ''
}
