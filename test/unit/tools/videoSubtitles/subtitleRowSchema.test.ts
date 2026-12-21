import { describe, expect, it } from 'vitest'

import { subtitleRowSchema } from '#src/tools/videoSubtitles/subtitleRowSchema'
import { caseRows } from '#test/cases/helpers'
import { subtitleRowSchemaSuite } from '#test/cases/unit/tools/videoSubtitles/subtitleRowSchema'

const cases = subtitleRowSchemaSuite.cases
const candidate = {
  language: 'en',
  subtitleType: 'automatic',
  status: 'candidate',
  unavailableReason: null,
}
const unavailable = {
  language: 'fr',
  subtitleType: 'manual',
  status: 'unavailable',
  unavailableReason: 'noSupportedFormat',
}

describe('subtitleRowSchema', () => {
  it.each(
    caseRows(cases.valid, {
      candidate,
      format: unavailable,
      url: { ...unavailable, language: null, unavailableReason: 'missingDownloadUrl' },
    }),
  )('$name', ({ data }) => {
    expect(subtitleRowSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.missing, {
      language: 'language',
      subtitleType: 'subtitleType',
      status: 'status',
      unavailableReason: 'unavailableReason',
    } as const),
  )('$name', ({ data: key }) => {
    const incomplete: Partial<typeof candidate> = { ...candidate }
    delete incomplete[key]
    expect(subtitleRowSchema.safeParse(incomplete).success).toBe(false)
  })

  it.each(
    caseRows(cases.invalid, {
      candidate: { ...candidate, unavailableReason: 'missingDownloadUrl' },
      unavailable: { ...unavailable, unavailableReason: null },
      reason: { ...unavailable, unavailableReason: 'unknown' },
      language: { ...candidate, language: 'EN-gb' },
      unknown: { ...candidate, language: 'und' },
      kind: { ...candidate, subtitleType: 'translated' },
      status: { ...candidate, status: 'other' },
      privateData: { ...candidate, tag: 'en-orig', url: 'https://example.com/' },
    }),
  )('$name', ({ data }) => {
    expect(subtitleRowSchema.safeParse(data).success).toBe(false)
  })
})
