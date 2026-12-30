import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// Admin: random chat switch and reported random chats (only reported chats can be read)
export default function RandomAdmin() {
  const [data, setData] = useState<any>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [msgs, setMsgs] = useState<any[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [note, setNote] = useState('')

  async function run(action: string, extra: Record<string, string> = {}) {
    const { data: d, error } = await supabase!.rpc('admin_random', { action, ...extra })
    if (error) { setNote(error.message); return null }
    setNote('')
    return d
  }
  async function act(action: string, extra: Record<string, string> = {}) {
    const d = await run(action, extra)
    if (d) setData(d)
  }
  useEffect(() => { act('list') }, [])

  async function view(id: string) {
    if (open === id) { setOpen(null); return }
    const d = await run('messages', { cid: id })
    if (!d) return
    setMsgs(d); setUrls({}); setOpen(id)
    const paths = (d as any[]).flatMap((m) => (m.image_path ? [m.image_path] : []))
    if (paths.length) {
      const { data: r } = await supabase!.functions.invoke('random-chat', { body: { action: 'urls', chat_id: id, paths } })
      if (r?.urls) setUrls(r.urls)
    }
  }

  async function remove(id: string) {
    if (!window.confirm('Delete this chat and its photos forever?')) return
    await act('delete', { cid: id })
    await supabase!.functions.invoke('random-chat', { body: { action: 'purge' } })
    setOpen(null)
    await act('list')
  }

  return (
    <>
      <h2 className="mt-8 text-lg text-gold-200">Random chat</h2>
      {note && <p className="text-sm text-gold-200">{note}</p>}
      {data && (
        <>
          <label className="mt-2 flex items-center gap-3 rounded-xl bg-navy-900 p-3">
            <input type="checkbox" checked={data.enabled} onChange={() => act('toggle')} />
            Random chat is on
          </label>
          {data.reports.length === 0 && <p className="mt-2 text-sm text-silver-500">No reported random chats.</p>}
          <ul className="mt-2 space-y-2">
            {data.reports.map((r: any) => (
              <li key={r.id} className="rounded-xl bg-navy-900 p-3 text-sm">
                <p><b>@{r.reporter ?? 'deleted user'}</b> reported <b>@{r.reported ?? 'deleted user'}</b></p>
                <p className="mt-1 text-silver-300">{r.reason}</p>
                <p className="text-xs text-silver-500">Deleted automatically after {new Date(r.until).toLocaleDateString()}</p>
                <div className="mt-2 flex gap-3 text-xs underline">
                  <button onClick={() => view(r.id)}>{open === r.id ? 'Hide' : 'View chat'}</button>
                  <button onClick={() => act(r.banned ? 'unban' : 'ban', { who: r.reported_id })}>{r.banned ? 'Allow random again' : 'Ban from random'}</button>
                  <button onClick={() => remove(r.id)} className="text-red-300">Delete</button>
                </div>
                {open === r.id && (
                  <div className="mt-2 space-y-1 border-t border-navy-700 pt-2">
                    {msgs.map((m) => (
                      <div key={m.id}><b className="text-gold-200">@{m.who}</b>: {m.body}
                        {m.image_path && urls[m.image_path] && <img src={urls[m.image_path]} alt="Photo" className="mt-1 max-h-48 rounded-lg" />}
                      </div>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
