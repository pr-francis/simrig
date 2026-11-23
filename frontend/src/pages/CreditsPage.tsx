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
          <h2 id="model-title">3D cars</h2>
          <dl>
            <dt>Cars</dt>
            <dd>
              The garage's built-in cars are designed and built in code for SimRig: bodies lofted from cross-sections, with
              wheels, wings and paint drawn by three.js. One stands in for any car whose model file is missing or does not
              load. The four cars the home page scrolls through are models, credited below.
            </dd>
            <dt>Models</dt>
            <dd>
              <a href="https://sketchfab.com/3d-models/2004-porsche-carrera-gt-a43be10ac0174dc0a35984c2d41d4058">
                2004 Porsche Carrera GT
              </a>{' '}
              by Ddiaz Design, <a href="http://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, compressed with glTF
              Transform.
            </dd>
            <dd>
              <a href="https://sketchfab.com/3d-models/2005-pagani-zonda-f-708ee246211244a88aa3c36f0f21f4df">
                2005 Pagani Zonda F
              </a>{' '}
              by Ddiaz Design, <a href="http://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>, compressed
              with glTF Transform.
            </dd>
            <dd>
              <a href="https://sketchfab.com/3d-models/2005-bmw-m3-e46-gtr-nfs-most-wanted-2999936a393340c0a389c6bd31961a63">
                2005 BMW M3 E46 GTR - NFS Most Wanted
              </a>{' '}
              by Ddiaz Design, <a href="http://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>, compressed
              with glTF Transform.
            </dd>
            <dd>
              <a href="https://sketchfab.com/3d-models/2021-lamborghini-countach-lpi-800-4-d76b94884432422b966d1a7f8815afb5">
                2021 Lamborghini Countach LPI 800-4
              </a>{' '}
              by Lexyc16, <a href="http://creativecommons.org/licenses/by-nc/4.0/">CC BY-NC 4.0</a>, compressed with glTF
              Transform.
            </dd>
            <dt>Pictures</dt>
            <dd>
              The racing screenshots used across the site were supplied for SimRig. The set includes images from
              Need for Speed Unbound. The original game artwork belongs to its respective rights holders.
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
            <dt>Decoder</dt>
            <dd>Google's Draco decoder, as three.js ships it, under the Apache 2.0 licence, for compressed car models.</dd>
            <dt>Moment</dt>
            <dd>The opening of the "How booking works" section is a moment file used unchanged.</dd>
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
