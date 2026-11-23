/**
 * A time whose digits roll into place, like an odometer, when its ancestor becomes active
 * (the closing screen: `data-active`, set by lib/story.ts). Each digit is a column of 0 to 9
 * that slides to its figure; anything else, like the colon, stays put.
 */
import type { CSSProperties } from 'react'

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

export function Odometer({ value }: { value: string }) {
  return (
    <>
      <span className="odo" aria-hidden="true">
        {[...value].map((char, index) =>
          /\d/.test(char) ? (
            <span key={index} className="odo__col">
              <span className="odo__stack" style={{ '--to': Number(char), '--k': index } as CSSProperties}>
                {DIGITS.map((digit) => (
                  <span key={digit}>{digit}</span>
                ))}
              </span>
            </span>
          ) : (
            <span key={index}>{char}</span>
          ),
        )}
      </span>
    </>
  )
}
