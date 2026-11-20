// cspell:words apos
import { describe, expect, it } from 'vitest'

import { formatWebVttCueText } from '#src/ytDlp/transcript/formatWebVttCueText'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { formatWebVttCueTextSuite } from '#test/cases/unit/ytDlp/transcript/formatWebVttCueText'

const cases = formatWebVttCueTextSuite.cases

describe('formatWebVttCueText', () => {
  it.each(
    caseRows(cases.plain, {
      empty: '',
      speech: '[音楽] ええ，ええ，こんちは．[笑い]',
      whitespace: ' \t first  \n\nsecond\u00A0 \t',
    }),
  )('$name', ({ data }) => {
    expect(formatWebVttCueText(data)).toBe(data)
  })

  it.each(
    caseRows(cases.decorations, {
      bold: { raw: '<b>重要です</b>', text: '重要です' },
      nested: { raw: '<b>first <i>second <u>third</u></i></b>', text: 'first second third' },
      classes: { raw: '<c.red.bg_blue>colored</c> text', text: 'colored text' },
      language: { raw: '<lang ja>日本語</lang> text', text: '日本語 text' },
    }),
  )('$name', ({ data }) => {
    expect(formatWebVttCueText(data.raw)).toBe(data.text)
  })

  it.each(
    caseRows(cases.characterReferences, {
      named: {
        raw: 'A &amp; B &quot;quoted&quot; &apos;text&apos;',
        text: 'A & B "quoted" \'text\'',
      },
      escapedTag: { raw: 'タグは &lt;b&gt;重要&lt;/b&gt;', text: 'タグは <b>重要</b>' },
      decimal: { raw: '&#128512; &#60;b&#62;', text: '😀 <b>' },
      hexadecimal: { raw: '&#x1F600; &#x26;', text: '😀 &' },
      doubleNamed: { raw: '&amp;lt;b&amp;gt;', text: '&lt;b&gt;' },
      doubleNumeric: { raw: '&amp;#128512; &amp;#x1F600;', text: '&#128512; &#x1F600;' },
      unknown: { raw: '&unknown; A & B', text: '&unknown; A & B' },
      replacement: { raw: '&#0; &#xD800; &#x110000;', text: '\uFFFD \uFFFD \uFFFD' },
    }),
  )('$name', ({ data }) => {
    expect(formatWebVttCueText(data.raw)).toBe(data.text)
  })

  it.each(
    caseRows(cases.internalTimes, {
      one: { raw: '今日は<00:00:02.000>晴れです．', text: '今日は晴れです．' },
      several: {
        raw: '<00:00:00.500><c>first</c><00:00:01.000> <c>second</c>\n<00:00:02.000>third',
        text: 'first second\nthird',
      },
    }),
  )('$name', ({ data }) => {
    expect(formatWebVttCueText(data.raw)).toBe(data.text)
  })

  it.each(
    caseRows(cases.voice, {
      normal: { raw: '<v 太郎>こんにちは</v>', text: '太郎: こんにちは' },
      omittedEnd: { raw: '<v Alice>Hello', text: 'Alice: Hello' },
      classes: { raw: '<v.loud.clear Alice>Hello</v>', text: 'Alice: Hello' },
      several: {
        raw: '<v Alice>Hello</v>\n<v Bob>Welcome</v>',
        text: 'Alice: Hello\nBob: Welcome',
      },
      references: { raw: '<v A &amp; B &#128512;>Hello</v>', text: 'A & B 😀: Hello' },
      once: { raw: '<v &amp;lt;Alice&amp;gt;>Hello</v>', text: '&lt;Alice&gt;: Hello' },
    }),
  )('$name', ({ data }) => {
    expect(formatWebVttCueText(data.raw)).toBe(data.text)
  })

  it.each(
    caseRows(cases.voiceWhitespace, {
      ascii: { raw: '<v \tAlice\n \fBob \t>  Hello \n </v>', text: 'Alice Bob:   Hello \n ' },
      references: { raw: '<v &#9;Alice&#10; Bob&#9;>Hello</v>', text: 'Alice Bob: Hello' },
      noBreak: {
        raw: '<v &nbsp;Alice&nbsp;Bob&nbsp;>Hello</v>',
        text: '\u00A0Alice\u00A0Bob\u00A0: Hello',
      },
      narrow: {
        raw: '<v \u202FAlice\u202FBob\u202F>Hello</v>',
        text: '\u202FAlice\u202FBob\u202F: Hello',
      },
      onlyNoBreak: { raw: '<v &nbsp;>Hello</v>', text: '\u00A0: Hello' },
    }),
  )('$name', ({ data }) => {
    expect(formatWebVttCueText(data.raw)).toBe(data.text)
  })

  it.each(
    caseRows(cases.emptyVoice, {
      absent: '<v>Hello</v>',
      spaces: '<v \t\n\f>Hello</v>',
    }),
  )('$name', ({ data }) => {
    expect(formatWebVttCueText(data)).toBe('Hello')
  })

  it.each(
    caseRows(cases.ruby, {
      complete: { raw: '<ruby>東京<rt>とうきょう</rt></ruby>', text: '東京（とうきょう）' },
      omittedReadingEnd: { raw: '<ruby>東京<rt>とうきょう</ruby>', text: '東京（とうきょう）' },
      endOfCue: { raw: '<ruby>東京<rt>とうきょう', text: '東京（とうきょう）' },
      styledReading: {
        raw: '<ruby>東京<rt><b>とう</b><i>きょう</i></rt></ruby>',
        text: '東京（とうきょう）',
      },
      severalPairs: {
        raw: '<ruby>東<rt>とう</rt>京<rt>きょう</rt></ruby>',
        text: '東（とう）京（きょう）',
      },
      nestedBase: {
        raw: '<ruby>東<ruby>京<rt>きょう</rt></ruby><rt>とうきょう</rt></ruby>',
        text: '東京（きょう）（とうきょう）',
      },
      nestedReading: {
        raw: '<ruby>漢<rt>かん<ruby>字<rt>じ</rt></ruby></rt></ruby>',
        text: '漢（かん字（じ））',
      },
      references: {
        raw: '<ruby>&lt;b&gt;<rt>&amp;lt;b&amp;gt;</rt></ruby>',
        text: '<b>（&lt;b&gt;）',
      },
    }),
  )('$name', ({ data }) => {
    expect(formatWebVttCueText(data.raw)).toBe(data.text)
  })

  it.each(
    caseRows(cases.outsideReading, {
      noRuby: { raw: '<rt>reading</rt> text', text: 'reading text' },
      decoratedParent: { raw: '<ruby>字<b><rt>reading</rt></b></ruby>', text: '字reading' },
    }),
  )('$name', ({ data }) => {
    expect(formatWebVttCueText(data.raw)).toBe(data.text)
  })

  it.each(
    caseRows(cases.unknownTags, {
      wrapper: { raw: 'before <unknown>kept</unknown> after', text: 'before kept after' },
      ruby: {
        raw: '<unknown><ruby>字<rt>じ</rt></ruby></unknown>',
        text: '字（じ）',
      },
      uppercase: { raw: '<V Alice>Hello</V>', text: 'Hello' },
    }),
  )('$name', ({ data }) => {
    expect(formatWebVttCueText(data.raw)).toBe(data.text)
  })

  it(caseTitle(cases.mismatchedEnd), () => {
    expect(formatWebVttCueText('<ruby>字<rt>read</i>ing</rt></ruby> tail')).toBe(
      '字（reading） tail',
    )
  })

  it.each(
    caseRows(cases.tagAtEnd, {
      opening: { raw: 'before <b', text: 'before ' },
      closing: { raw: '<ruby>東<rt>とう</rt', text: '東（とう）' },
    }),
  )('$name', ({ data }) => {
    expect(formatWebVttCueText(data.raw)).toBe(data.text)
  })

  it(caseTitle(cases.repeatedLines), () => {
    const text = 'again again\nsame line\nsame line'
    expect(formatWebVttCueText(text)).toBe(text)
  })

  it(caseTitle(cases.isolatedCalls), () => {
    const raw = '<v Alice><ruby>字<rt>じ'
    expect(formatWebVttCueText(raw)).toBe('Alice: 字（じ）')
    expect(formatWebVttCueText('plain text')).toBe('plain text')
    expect(formatWebVttCueText(raw)).toBe('Alice: 字（じ）')
  })
})
