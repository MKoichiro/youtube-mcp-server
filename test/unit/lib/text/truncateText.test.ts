import { describe, expect, it } from 'vitest'

import { truncateText } from '#lib/text/truncateText'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { truncateTextSuite } from '#test/cases/unit/lib/text/truncateText'

const cases = truncateTextSuite.cases

/** A base character and combining accent form one visible character. */
const COMBINED_CHARACTER = 'é'

/** Four people joined with zero-width joiners form one visible emoji. */
const FAMILY_EMOJI = '\u{1F468}‍\u{1F469}‍\u{1F467}‍\u{1F466}'

describe('truncateText', () => {
  // Return the prefix up to the limit when another character follows.
  it.each(
    caseRows(cases.truncatesPastLimit, {
      zero: { text: 'abc', maxChars: 0, expected: '' },
      one: { text: 'abc', maxChars: 1, expected: 'a' },
      oneOverLimit: { text: 'abcd', maxChars: 3, expected: 'abc' },
      fiveHundred: { text: 'a'.repeat(501), maxChars: 500, expected: 'a'.repeat(500) },
    }),
  )('$name', ({ data: { text, maxChars, expected } }) => {
    expect(truncateText(text, maxChars)).toEqual({ text: expected, truncated: true })
  })

  // Report no truncation when the input exactly fits or is empty.
  it.each(
    caseRows(cases.keepsTextWithinLimit, {
      exactLimit: { text: 'abc', maxChars: 3 },
      belowLimit: { text: 'ab', maxChars: 3 },
      exactFiveHundred: { text: 'a'.repeat(500), maxChars: 500 },
      emptyWithLimit: { text: '', maxChars: 3 },
      emptyWithZero: { text: '', maxChars: 0 },
    }),
  )('$name', ({ data: { text, maxChars } }) => {
    expect(truncateText(text, maxChars)).toEqual({ text, truncated: false })
  })

  // Count a user-perceived character once even when it occupies multiple UTF-16 code units.
  it.each(
    caseRows(cases.graphemeClusters, {
      japanese: { text: 'あいうえお', maxChars: 3, expected: 'あいう' },
      combiningMark: {
        text: `${COMBINED_CHARACTER}${COMBINED_CHARACTER}`,
        maxChars: 1,
        expected: COMBINED_CHARACTER,
      },
      emoji: { text: '😀😀😀', maxChars: 2, expected: '😀😀' },
      familyEmoji: {
        text: `${FAMILY_EMOJI}${FAMILY_EMOJI}`,
        maxChars: 1,
        expected: FAMILY_EMOJI,
      },
      crlf: { text: 'a\r\nb', maxChars: 2, expected: 'a\r\n' },
    }),
  )('$name', ({ data: { text, maxChars, expected } }) => {
    expect(truncateText(text, maxChars)).toEqual({ text: expected, truncated: true })
  })

  // Preserve whitespace, decomposed characters and line breaks without appending an ellipsis.
  it(caseTitle(cases.preservesText), () => {
    expect(truncateText('  é\r\nabc  ', 4)).toEqual({
      text: '  é\r\n',
      truncated: true,
    })
    expect(truncateText('  é\nabc  ', 100)).toEqual({
      text: '  é\nabc  ',
      truncated: false,
    })
  })

  // Stop scanning at the end of the string regardless of the size limit.
  it(caseTitle(cases.largeLimit), () => {
    expect(truncateText('あいう', Number.MAX_SAFE_INTEGER)).toEqual({
      text: 'あいう',
      truncated: false,
    })
  })
})
