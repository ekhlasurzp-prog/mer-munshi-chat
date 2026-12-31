// The two Songjog leaves, always gently moving, with "typing" dots where they meet
export default function LiveLogo({ size = 40 }: { size?: number }) {
  return (
    <svg className="live-logo shrink-0" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Songjog logo">
      <path className="live-left" fill="#8FB0EE" d="M26 6c14 0 25 11 25 25S40 56 26 56H4c-1.5 0-2.500-1-2.500-2.500V31C1.500 17 12 6 26 6z" />
      <path className="live-right" fill="#3F7BE0" fillOpacity=".88" d="M42 20c-12 0-22 9-22 21s10 19 22 19h18c1.500 0 2.500-1 2.500-2.500V41c0-12-9-21-20.500-21z" />
      {[31, 41, 51].map((x, i) => <circle key={x} className="live-dot" style={{ animationDelay: `${i * 0.18}s` }} cx={x} cy="41" r="3" fill="#fff" />)}
    </svg>
  )
}
