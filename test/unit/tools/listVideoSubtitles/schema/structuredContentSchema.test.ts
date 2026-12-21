import { describe, expect, it } from 'vitest'

import { listVideoSubtitlesOutputSchema } from '#src/tools/listVideoSubtitles/schema/structuredContentSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { listVideoSubtitlesOutputSchemaSuite } from '#test/cases/unit/tools/listVideoSubtitles/schema/structuredContentSchema'
import { YTF } from '#test/fixtures/youtube'

const cases = listVideoSubtitlesOutputSchemaSuite.cases
const videoId = YTF.VIDEO_ID.DEFAULT
const candidate = {
  language: 'en',
  subtitleType: 'automatic',
  status: 'candidate',
  unavailableReason: null,
}
const unavailable = {
  language: 'ja',
  subtitleType: 'manual',
  status: 'unavailable',
  unavailableReason: 'missingDownloadUrl',
}

describe('listVideoSubtitlesOutputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      empty: { videoId, subtitles: [] },
      tracks: { videoId, subtitles: [candidate, unavailable] },
    }),
  )('$name', ({ data }) => {
    expect(listVideoSubtitlesOutputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      id: { videoId: `https://youtu.be/${videoId}`, subtitles: [] },
      missing: { videoId },
      nullRows: { videoId, subtitles: null },
      cursor: { videoId, subtitles: [], nextCursor: null },
      inconsistent: { videoId, subtitles: [{ ...unavailable, unavailableReason: null }] },
      private: { videoId, subtitles: [{ ...candidate, tag: 'en-orig' }] },
      error: { videoId, subtitles: [candidate], error: { code: 3119, message: 'No match.' } },
    }),
  )('$name', ({ data }) => {
    expect(listVideoSubtitlesOutputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.json), () => {
    const schema = listVideoSubtitlesOutputSchema.toJSONSchema()
    expect(schema.required?.toSorted()).toEqual(['subtitles', 'videoId'])
    expect(schema.additionalProperties).toBe(false)
    expect(schema.properties?.subtitles).toMatchObject({ type: 'array' })
    expect(schema.properties?.subtitles).not.toHaveProperty('minItems')
  })
})
