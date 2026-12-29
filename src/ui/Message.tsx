import type { ReactNode } from 'react'

export function Message({ title, detail, children }: { title: string; detail: string; children?: ReactNode }) {
  return (
    <section className="message" role="alert">
      <h1>{title}</h1>
      <p>{detail}</p>
      <div className="actions">{children}</div>
    </section>
  )
}
