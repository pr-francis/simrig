import { Link } from 'react-router'
import { SplitText } from '../components/SplitText'
import { useTitle } from '../lib/hooks'

/** A car off the track and in the gravel: the one page that has this picture. */
export function NotFoundPage() {
  useTitle('Page not found')
  return (
    <div className="off-track">
      <div className="page off-track__body">
        <div className="page-head">
          <h1 aria-label="Off track">
            <SplitText text="Off track" by="char" />
          </h1>
          <p>There is no page at this address.</p>
        </div>
        <Link className="btn btn--primary" to="/">
          Back to the start
        </Link>
      </div>
    </div>
  )
}
