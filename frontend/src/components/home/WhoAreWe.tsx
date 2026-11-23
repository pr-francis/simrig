/**
 * Who are we? The first section with a car. What the lab is, in four figures that count up
 * as the section arrives, and who made it.
 */
import { useStore } from '../../store'
import { CountUp } from '../CountUp'
import { SplitText } from '../SplitText'
import type { CSSProperties } from 'react'

/** This section's place in the story: the welcome section is 0. */
const INDEX = 1

const FACTS = [
  { to: 6, label: 'Rigs', note: 'Single screen, triple screen and VR' },
  { to: 3, label: 'Circuits', note: 'Monza, Spa-Francorchamps and Suzuka' },
  { to: 4, label: 'Cars', note: 'In the garage you are scrolling through' },
  { to: 12, label: 'Hours a day', note: 'Open 10:00 to 22:00' },
]

export function WhoAreWe() {
  const active = useStore((state) => state.storyIndex === INDEX)
  return (
    <section className="screen" id="who" data-story aria-labelledby="who-title">
      <div className="wrap">
        <h2 id="who-title" aria-label="Who are we?">
          <SplitText text="Who are we?" />
        </h2>
        <p className="section-intro" data-reveal style={{ '--d': 160 } as CSSProperties}>
          SimRig is a racing-simulator lab. You book a rig by the half hour and drive; our staff time your laps and show
          your gap to a real Formula 1 pole lap.
        </p>
        <ul className="facts" data-ui>
          {FACTS.map((fact, index) => (
            <li key={fact.label} data-reveal style={{ '--d': 260 + index * 90 } as CSSProperties}>
              <div className="facts__item">
                <p className="facts__figure">
                  <CountUp to={fact.to} active={active} />
                </p>
                <p className="facts__label">{fact.label}</p>
                <p className="facts__note">{fact.note}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="who__team" data-reveal style={{ '--d': 640 } as CSSProperties}>
          Built by TEAM-PRS, Pierre Ramez Francis and Mohamed Ali Saafan, for Web Design Concepts, Fall 2026.
        </p>
        <div className="screen__foot" data-reveal style={{ '--d': 720 } as CSSProperties}>
          <a className="link" href="#today">
            Meet the rigs
          </a>
        </div>
      </div>
    </section>
  )
}
