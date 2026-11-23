import type { ReactNode } from 'react'

export interface NoticeMessage {
  kind: 'ok' | 'error' | 'info'
  title: string
  detail?: ReactNode
  /** the HTTP status behind the message, shown small for the evidence screenshots */
  status?: number
}

/**
 * A polite live region. The region itself is always in the DOM so screen readers
 * announce each new message; only its contents change.
 */
export function Notice({ message, id }: { message: NoticeMessage | null; id?: string }) {
  return (
    <div role="status" aria-live="polite" aria-atomic="true" id={id}>
      {message ? (
        <div key={`${message.kind}:${message.status ?? ''}:${message.title}`} className={`notice notice--${message.kind}`}>
          <p className="notice__title">{message.title}</p>
          {message.detail ? <div>{message.detail}</div> : null}
          {message.status ? <p className="notice__code">HTTP {message.status}</p> : null}
        </div>
      ) : null}
    </div>
  )
}
