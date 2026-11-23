import { useTitle } from '../lib/hooks'

export function CreditsPage() {
  useTitle('Credits')
  return (
    <div className="page">
      <div className="page-head">
        <h1>Credits and licences</h1>
        <p>Everything SimRig shows that we did not make ourselves, where it came from, and its licence.</p>
      </div>

      <div className="credits">
        <section aria-labelledby="model-title">
          <h2 id="model-title">3D car</h2>
          <dl>
            <dt>Model</dt>
            <dd>
              <a href="https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept">Car Concept</a> by
              Eric Chadwick, Darmstadt Graphics Group GmbH (2024), from the Khronos glTF Sample Assets.
            </dd>
            <dt>Licence</dt>
            <dd>
              <a href="https://creativecommons.org/licenses/by/4.0/">Creative Commons Attribution 4.0 (CC-BY 4.0)</a>.
            </dd>
            <dt>Based on</dt>
            <dd>
              <a href="https://sketchfab.com/3d-models/free-concept-car-004-public-domain-cc0-4cba124633eb494eadc3bb0c4660ad7e">
                Free Concept Car 004
              </a>{' '}
              by Unity Fan, public domain (CC0).
            </dd>
            <dt>Our changes</dt>
            <dd>
              Removed the Khronos and 3D Commerce logos (the licence excludes them), replaced the number plate, dropped the
              material variants, and compressed the model with glTF Transform.
            </dd>
          </dl>
        </section>

        <section aria-labelledby="light-title">
          <h2 id="light-title">Studio lighting</h2>
          <dl>
            <dt>Environment</dt>
            <dd>
              <a href="https://polyhaven.com/a/studio_small_03">Studio Small 03</a> by Sergej Majboroda, Poly Haven, at 1K.
            </dd>
            <dt>Licence</dt>
            <dd>
              <a href="https://polyhaven.com/license">CC0</a>, no attribution required. Credited anyway.
            </dd>
          </dl>
        </section>

        <section aria-labelledby="laps-title">
          <h2 id="laps-title">Pro reference laps</h2>
          <p className="section-intro">
            The vs Pro column compares each lap with a real 2025 Formula 1 qualifying pole lap, typed in by hand from these
            results pages.
          </p>
          <dl>
            <dt>Monza</dt>
            <dd>
              VER, 1:18.792, 2025 Italian Grand Prix qualifying.{' '}
              <a href="https://www.formula1.com/en/results/2025/races/1268/italy/qualifying">Formula 1 results</a>
            </dd>
            <dt>Spa-Francorchamps</dt>
            <dd>
              NOR, 1:40.562, 2025 Belgian Grand Prix qualifying.{' '}
              <a href="https://www.fia.com/news/f1-norris-takes-belgium-pole-ahead-piastri-and-leclerc">FIA report</a>
            </dd>
            <dt>Suzuka</dt>
            <dd>
              VER, 1:26.983, 2025 Japanese Grand Prix qualifying.{' '}
              <a href="https://www.formula1.com/en/results/2025/races/1256/japan/qualifying">Formula 1 results</a>
            </dd>
          </dl>
        </section>

        <section aria-labelledby="type-title">
          <h2 id="type-title">Typefaces and code</h2>
          <dl>
            <dt>Saira</dt>
            <dd>By Omnibus-Type, SIL Open Font License 1.1, self-hosted through Fontsource.</dd>
            <dt>Martian Mono</dt>
            <dd>By Evil Martians, SIL Open Font License 1.1, self-hosted through Fontsource.</dd>
            <dt>Libraries</dt>
            <dd>
              React, React Router, three.js, React Three Fiber, drei, Zustand and Vite on the front end, all under the MIT
              licence. Flask (BSD 3-Clause) and pytest (MIT) on the server, with SQLite, which is in the public domain.
            </dd>
          </dl>
        </section>

        <p className="dim">
          Formula 1 and F1 are trademarks of Formula One Licensing BV. SimRig is a student project and is not affiliated
          with Formula 1, the FIA or any team.
        </p>
      </div>
    </div>
  )
}
