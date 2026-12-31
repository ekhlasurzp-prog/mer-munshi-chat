import { useState } from 'react'
import { supabase } from '../lib/supabase'

// Removes every account except the main admins. The database checks who is asking.
export default function RemoveAccounts({ onDone }: { onDone: () => void }) {
  const [plan, setPlan] = useState<{ remove: number; keep: string[] } | null>(null)
  const [typed, setTyped] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(confirm: string) {
    setBusy(true); setMsg('')
    const { data, error } = await supabase!.rpc('admin_remove_accounts', { confirm })
    setBusy(false)
    if (error) { setMsg(error.message); return }
    if (confirm !== 'DELETE') { setPlan(data as { remove: number; keep: string[] }); return }
    setPlan(null); setTyped('')
    setMsg(`Removed ${(data as { removed: number }).removed} accounts.`)
    onDone()
  }

  return (
    <div className="mt-8">
      <h2 className="text-lg text-gold-200">Remove all old accounts</h2>
      <p className="text-xs text-silver-500">Permanently deletes every account and their chats, except the main admins. This cannot be undone.</p>
      {!plan && <button onClick={() => run('')} disabled={busy} className="btn-ghost mt-2 w-full">Check how many</button>}
      {plan && (
        <div className="card mt-2 space-y-2 text-sm">
          <p><b>{plan.remove}</b> accounts will be deleted.</p>
          <p className="break-all">Kept: {plan.keep.join(', ')}</p>
          <p>Type DELETE to confirm.</p>
          <input className="field" value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" />
          <div className="flex gap-3">
            <button onClick={() => { setPlan(null); setTyped('') }} className="btn-ghost flex-1">Cancel</button>
            <button onClick={() => run('DELETE')} disabled={busy || typed !== 'DELETE' || plan.remove === 0}
              className="flex-1 rounded-2xl bg-red-500 px-4 py-3 font-semibold text-white disabled:opacity-40">
              {busy ? 'Removing...' : 'Delete'}
            </button>
          </div>
        </div>
      )}
      {msg && <p className="mt-2 text-sm text-gold-200">{msg}</p>}
    </div>
  )
}
