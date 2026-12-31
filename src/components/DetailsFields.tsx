import { DISTRICTS, Details, INTERESTS } from '../lib/profile'

// Name, bio, district and interests; used when joining and on the profile page
export default function DetailsFields({ value, onChange }: { value: Details; onChange: (d: Details) => void }) {
  const set = (p: Partial<Details>) => onChange({ ...value, ...p })
  const toggle = (i: string) => set({
    interests: value.interests.includes(i) ? value.interests.filter((x) => x !== i) : [...value.interests, i].slice(0, 5),
  })
  return (
    <div className="space-y-4 text-left">
      <label className="block text-sm">Your name
        <input className="field mt-1" value={value.display_name} maxLength={40} autoComplete="name"
          onChange={(e) => set({ display_name: e.target.value })} placeholder="The name people will see" />
      </label>
      <label className="block text-sm">Bio <span className="opacity-60">(optional, {value.bio.length}/160)</span>
        <textarea className="field mt-1" rows={3} maxLength={160} value={value.bio}
          onChange={(e) => set({ bio: e.target.value })} placeholder="A few words about you" />
      </label>
      <label className="block text-sm">District <span className="opacity-60">(optional)</span>
        <select className="field mt-1" value={value.district} onChange={(e) => set({ district: e.target.value })}>
          <option value="">Do not show</option>
          {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </label>
      <div className="text-sm">Interests <span className="opacity-60">(optional, up to 5)</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {INTERESTS.map((i) => (
            <button type="button" key={i} onClick={() => toggle(i)} aria-pressed={value.interests.includes(i)}
              className={`rounded-full border px-3 py-1 text-sm ${value.interests.includes(i) ? 'border-[#3f7be0] bg-[#3f7be0] text-white' : 'border-[#8fb0ee]/60'}`}>
              {i}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
