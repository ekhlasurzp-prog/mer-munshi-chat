import { Gender } from '../lib/profile'

export default function GenderPicker({ value, onChange }: { value: Gender | null; onChange: (g: Gender) => void }) {
  return (
    <div className="text-sm">
      <p>আপনি কে? <span className="opacity-60">(বাধ্যতামূলক, পরে বদলানো যাবে না)</span></p>
      <div className="mt-2 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Gender">
        {([['m', 'পুরুষ (Male)'], ['f', 'মহিলা (Female)']] as const).map(([v, label]) => (
          <button type="button" key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)}
            className={`rounded-2xl border px-3 py-3 font-semibold ${value === v ? 'border-[#3f7be0] bg-[#3f7be0] text-white' : 'border-[#8fb0ee]/60'}`}>
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}
