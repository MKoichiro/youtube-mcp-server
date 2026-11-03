import { describe, expect, it } from 'vitest'

import { truncateText } from '#lib/text/truncateText'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { truncateTextSuite } from '#test/cases/unit/lib/text/truncateText'

const cases = truncateTextSuite.cases

/** 結合アクセントを続けた，1 文字に見える文字． */
const COMBINED_CHARACTER = 'é'

/** ゼロ幅接合子で 4 人を結合した，1 文字に見える絵文字． */
const FAMILY_EMOJI = '\u{1F468}‍\u{1F469}‍\u{1F467}‍\u{1F466}'

describe('truncateText', () => {
  // 上限の次の文字がある場合は，上限までの接頭部分を返す．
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

  // 上限の次の文字がなければ短縮ではなく，上限ちょうどと空文字列も false になる．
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

  // UTF-16 単位では 2 以上になる文字を，見た目の 1 文字として数える．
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

  // 空白，分解された文字，改行を含め，省略記号も足さずに元の文字列のまま返す．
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

  // 上限の大きさによらず，文字列の終端で走査を終える．
  it(caseTitle(cases.largeLimit), () => {
    expect(truncateText('あいう', Number.MAX_SAFE_INTEGER)).toEqual({
      text: 'あいう',
      truncated: false,
    })
  })
})
