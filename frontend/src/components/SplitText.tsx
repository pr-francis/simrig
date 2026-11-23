/**
 * Text that arrives word by word, or letter by letter. The words and letters are masked so
 * each rises into its line; they wait for an ancestor to say go (`data-go` on the welcome
 * section, `data-active` on a section of the story: styles/home/reveal.css), and rewind when
 * it goes. The split copy is hidden from assistive technology, so the heading that holds it
 * names itself with aria-label (the same text).
 */
import { Fragment, type CSSProperties } from 'react'

interface Props {
  text: string
  /** split into words (default) or into letters */
  by?: 'word' | 'char'
  /** letters rise towards the cursor (the welcome headline; see Hero.tsx) */
  prox?: boolean
  /** the first piece's place in the stagger, so lines can follow each other */
  from?: number
}

export function SplitText({ text, by = 'word', prox = false, from = 0 }: Props) {
  const words = text.split(' ')
  // Each piece's place in the stagger counts on from the line before.
  const starts = words.reduce<number[]>((list, _word, index) => {
    const before = index === 0 ? from : list[index - 1] + (by === 'char' ? words[index - 1].length : 1)
    return [...list, before]
  }, [])
  return (
    <>
      <span className="split" aria-hidden="true">
        {words.map((word, w) => (
          <Fragment key={w}>
            <span className="split__word">
              {by === 'char' ? (
                [...word].map((letter, c) => (
                  <span
                    key={c}
                    className="split__char"
                    data-prox={prox ? '' : undefined}
                    style={{ '--i': starts[w] + c } as CSSProperties}
                  >
                    <span className="split__inner">{letter}</span>
                  </span>
                ))
              ) : (
                <span className="split__inner" style={{ '--i': starts[w] } as CSSProperties}>
                  {word}
                </span>
              )}
            </span>
            {w < words.length - 1 ? ' ' : null}
          </Fragment>
        ))}
      </span>
    </>
  )
}
