import { Link } from 'react-router'
import { useTitle } from '../lib/hooks'

export function NotFoundPage() {
  useTitle('Page not found')
  return (
    <div className="page">
      <div className="page-head">
        <h1>Off track</h1>
        <p>There is no page at this address.</p>
      </div>
      <Link className="btn" to="/">
        Back to the start
      </Link>
    </div>
  )
}
