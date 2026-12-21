import { assert, describe, expect, expectTypeOf, it } from 'vitest'

import { AppError } from '#src/errors/index'
import {
  type NoMatchingSubtitles,
  noMatchingSubtitlesSchema,
} from '#src/tools/getVideoTranscript/schema/noMatchingSubtitlesSchema'
import { buildSubtitleList } from '#src/tools/videoSubtitles/buildSubtitleList'
import { checkSubtitleList } from '#src/tools/videoSubtitles/checkSubtitleList'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { noMatchingSubtitlesSchemaSuite } from '#test/cases/unit/tools/getVideoTranscript/schema/noMatchingSubtitlesSchema'
import { frenchAndEnglishSubtitles as info } from '#test/fixtures/subtitleInfo'
import { createSubtitleInventory } from '#test/fixtures/subtitleInventory'

const cases = noMatchingSubtitlesSchemaSuite.cases
const videoId = info.id
const error = { code: 3119, message: 'No downloadable subtitles match the requested criteria.' }
const english = {
  language: 'en',
  subtitleType: 'automatic',
  status: 'candidate',
  unavailableReason: null,
}
const subtitles = [
  english,
  {
    language: 'fr',
    subtitleType: 'manual',
    status: 'unavailable',
    unavailableReason: 'noSupportedFormat',
  },
]
const body = { videoId, error, subtitles }

describe('noMatchingSubtitlesSchema', () => {
  it(caseTitle(cases.valid), () => {
    const list = checkSubtitleList(createSubtitleInventory(info))
    assert(list.status === 'complete')
    const { code, message } = new AppError('TRANSCRIPT_NO_MATCHING_SUBTITLES')
    const parsed = noMatchingSubtitlesSchema.parse({
      videoId,
      error: { code, message },
      subtitles: buildSubtitleList(list.groups),
    })
    expect(parsed).toStrictEqual(body)
    expectTypeOf<NoMatchingSubtitles['error']['code']>().toEqualTypeOf<3119>()
  })

  it.each(
    caseRows(cases.invalid, {
      code: { ...body, error: { ...error, code: 3120 } },
      message: { ...body, error: { code: 3119 } },
      noError: { videoId, subtitles },
      noVideo: { error, subtitles },
      missingList: { videoId, error },
      empty: { ...body, subtitles: [] },
      row: { ...body, subtitles: [{ ...english, unavailableReason: 'missingDownloadUrl' }] },
      extra: { ...body, nextCursor: null },
      private: { ...body, subtitles: [{ ...english, url: 'https://example.com/private' }] },
    }),
  )('$name', ({ data }) => {
    expect(noMatchingSubtitlesSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.json), () => {
    const schema = noMatchingSubtitlesSchema.toJSONSchema()
    expect(schema.required?.toSorted()).toStrictEqual(['error', 'subtitles', 'videoId'])
    expect(schema.properties).toMatchObject({
      error: { properties: { code: { const: 3119 } } },
      subtitles: { type: 'array', minItems: 1 },
    })
  })
})
