import { supabase } from './supabase'

// Ads run only inside the Android app (Google AdMob). On the website nothing here does anything.
// Rule: at most one interstitial ad every 30 minutes, shown only when the person is free (not in a chat).
type Cap = { isNativePlatform?: () => boolean; registerPlugin?: (name: string) => unknown }
const cap = () => (window as unknown as { Capacitor?: Cap }).Capacitor
export const isNativeApp = () => !!cap()?.isNativePlatform?.()

type AdMobApi = {
  initialize: (o: Record<string, unknown>) => Promise<unknown>
  prepareInterstitial: (o: { adId: string }) => Promise<unknown>
  showInterstitial: () => Promise<unknown>
}

const LAST_SHOWN = 'mmc-ad-shown'
const LAST_TRY = 'mmc-ad-try'
const COOLDOWN = 30 * 60 * 1000 // after an ad, no other ad for 30 minutes
const RETRY_GAP = 5 * 60 * 1000 // after a failed try, wait 5 minutes

let plugin: AdMobApi | null = null
let ready = false
let busy = false

const read = (k: string) => { try { return Number(localStorage.getItem(k) || 0) } catch { return 0 } }
const write = (k: string) => { try { localStorage.setItem(k, String(Date.now())) } catch { /* ignore */ } }
const log = (kind: string) => { supabase?.rpc('log_ad_event', { k: kind }).then(() => {}) }

export async function maybeShowInterstitial(): Promise<boolean> {
  const sb = supabase
  if (!sb || !isNativeApp() || busy) return false
  if (Date.now() - read(LAST_SHOWN) < COOLDOWN) return false
  if (Date.now() - read(LAST_TRY) < RETRY_GAP) return false
  busy = true
  try {
    const { data } = await sb.rpc('get_ads_config')
    const cfg = data as { enabled?: boolean; interstitial_id?: string } | null
    if (!cfg?.enabled || !cfg.interstitial_id) return false
    plugin = plugin ?? (cap()?.registerPlugin?.('AdMob') as AdMobApi | undefined) ?? null
    if (!plugin) return false
    write(LAST_TRY)
    if (!ready) { await plugin.initialize({}); ready = true }
    log('interstitial_requested')
    try {
      await plugin.prepareInterstitial({ adId: cfg.interstitial_id })
      await plugin.showInterstitial()
      write(LAST_SHOWN)
      log('interstitial_shown')
      return true
    } catch {
      log('interstitial_failed')
      return false
    }
  } catch {
    return false
  } finally {
    busy = false
  }
}
