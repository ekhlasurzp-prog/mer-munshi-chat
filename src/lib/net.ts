// True on a very slow or data-saving connection. Photos and voice notes then load only when tapped.
type NetInfo = { saveData?: boolean; effectiveType?: string }

export function isSlowNet(): boolean {
  const c = (navigator as unknown as { connection?: NetInfo }).connection
  // Browsers without this information are treated as normal speed
  return Boolean(c && (c.saveData || c.effectiveType === 'slow-2g' || c.effectiveType === '2g'))
}
