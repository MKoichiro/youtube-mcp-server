import { describe, expect, it } from 'vitest'

import { detectSubtitleGaps } from '#src/ytDlp/subtitles/detectSubtitleGaps'
import { caseRows } from '#test/cases/helpers'
import { detectSubtitleGapsSuite } from '#test/cases/unit/ytDlp/subtitles/detectSubtitleGaps'

const cases = detectSubtitleGapsSuite.cases
const intermediate = 'WARNING: [youtube] Some web client subtitles require a PO Token.'
const final = 'There are missing subtitles languages because a PO token was not provided.'
const manual = 'Subtitles for these languages are missing: ja, fr.'
const automatic = 'Automatic captions for 2 languages are missing.'

describe('detectSubtitleGaps', () => {
  it.each(
    caseRows(cases.none, {
      silent: '',
      intermediate,
      unrelated: 'WARNING: [youtube] Some formats have been skipped.',
      failure: 'ERROR: Unable to download video subtitles.',
      details: `${manual} ${automatic}`,
    }),
  )('$name', ({ data }) => {
    expect(detectSubtitleGaps(data)).toBe('none')
  })

  it.each(
    caseRows(cases.final, {
      manual: { stderr: `WARNING: [youtube] 12345678901: ${final} ${manual}\n`, gaps: 'manual' },
      automatic: {
        stderr: `${intermediate}\r\n${final} Automatic captions for 1 languages are missing.\r\n`,
        gaps: 'automatic',
      },
      both: { stderr: `${final} ${manual} ${automatic}`, gaps: 'both' },
      wrapped: { stderr: `[youtube] ${final}\n  ${manual}\r\n  ${automatic}`, gaps: 'both' },
      separate: { stderr: `${final} ${manual}\nWARNING: ${final} ${automatic}`, gaps: 'both' },
      unknown: { stderr: `${automatic}\n${final}\nWARNING: ${manual}`, gaps: 'unknown' },
      malformed: {
        stderr: `${final} Automatic captions for several languages are missing.`,
        gaps: 'unknown',
      },
    }),
  )('$name', ({ data }) => {
    expect(detectSubtitleGaps(data.stderr)).toBe(data.gaps)
  })
})
