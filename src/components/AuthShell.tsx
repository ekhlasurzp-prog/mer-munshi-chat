import { ReactNode } from 'react'

// Light sign-in screen: the two Songjog leaves come in from both sides and join
export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="sj-auth">
      <span className="sj-bg sj-bg-left" aria-hidden />
      <span className="sj-bg sj-bg-right" aria-hidden />
      <main className="sj-card">
        <a href="#/" className="sj-brand" aria-label="Songjog home">
          <span className="sj-mark" aria-hidden><i /><i /></span>
          <b>Songjog</b>
        </a>
        {children}
      </main>
    </div>
  )
}
