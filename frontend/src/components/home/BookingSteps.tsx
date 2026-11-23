/**
 * How booking works: three steps in order, each beside the piece of SimRig it ends in. The
 * section carries the page's dealt moment (iris-opens), mounted from public/assets/moments.
 */
import { useRef } from 'react'
import type { CSSProperties } from 'react'
import type { Car } from '../../api'
import { useMoment } from '../../lib/useMoment'
import { StatusTag } from '../bits'
import { SplitText } from '../SplitText'

/** The three steps of a session, each beside the piece of SimRig it ends in. */
export function BookingSteps({ car }: { car: Car | null }) {
  const section = useRef<HTMLElement>(null)
  useMoment(section)
  return (
    <section className="screen" id="booking" data-story aria-labelledby="booking-title" ref={section} data-moment="iris-opens">
      <div className="wrap">
        <h2 id="booking-title" aria-label="How booking works">
          <SplitText text="How booking works" />
        </h2>
        <p className="section-intro" data-reveal style={{ '--d': 140 } as CSSProperties}>Three steps from a free slot to a time on the board.</p>
        <ol className="steps" data-ui>
          <li data-reveal style={{ '--d': 200 } as CSSProperties}>
            <span className="steps__number time" aria-hidden="true">1</span>
            <h3>Book a rig</h3>
            <p>Pick a free half hour and stay 30 to 120 minutes. You can hold two upcoming sessions.</p>
            <div className="steps__panel" aria-hidden="true">
              <p className="steps__panel-head">
                Eau Rouge <span className="dim">Triple screen</span>
              </p>
              <ul className="steps__strip">
                <li className="slot slot--taken" />
                <li className="slot slot--taken" />
                <li className="slot slot--mine" />
                <li className="slot slot--mine" />
                <li className="slot slot--free" />
                <li className="slot slot--free" />
              </ul>
              <p className="time steps__panel-foot">14:30 to 15:30, yours</p>
            </div>
          </li>
          <li data-reveal style={{ '--d': 360 } as CSSProperties}>
            <span className="steps__number time" aria-hidden="true">2</span>
            <h3>Check in at the lab</h3>
            <p>Staff check you in when you arrive. A session nobody turns up for becomes a no-show.</p>
            <div className="steps__panel" aria-hidden="true">
              <p className="steps__panel-head">
                <span className="time">14:30–15:30</span> <span className="dim">60 min</span>
              </p>
              <p className="steps__panel-name">Eau Rouge</p>
              <StatusTag status="checked_in" />
            </div>
          </li>
          <li data-reveal style={{ '--d': 520 } as CSSProperties}>
            <span className="steps__number time" aria-hidden="true">3</span>
            <h3>Laps on the leaderboard</h3>
            <p>Staff record each lap with its track and car, and your best one goes on the leaderboard.</p>
            <div className="steps__panel" aria-hidden="true">
              <p className="steps__panel-head">
                Monza <span className="dim">{car?.name ?? 'Your car'}</span>
              </p>
              <p className="steps__lap">
                <span className="time time--pb">1:47.902</span> <span className="chip chip--pb">Personal best</span>
              </p>
              <p className="time steps__panel-foot">+29.110 to the pole</p>
            </div>
          </li>
        </ol>
      </div>
    </section>
  )
}
