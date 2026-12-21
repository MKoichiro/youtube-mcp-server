import { describe, expect, it } from 'vitest'

import { listVideoSubtitlesInputSchema } from '#src/tools/listVideoSubtitles/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { listVideoSubtitlesInputSchemaSuite } from '#test/cases/unit/tools/listVideoSubtitles/schema/inputSchema'
import { YTF } from '#test/fixtures/youtube'

const cases = listVideoSubtitlesInputSchemaSuite.cases
const video = YTF.VIDEO_ID.DEFAULT

describe('listVideoSubtitlesInputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      id: { video },
      url: { video: `https://youtu.be/${video}?t=30` },
      empty: { video: '' },
    }),
  )('$name', ({ data }) => {
    expect(listVideoSubtitlesInputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      missing: {},
      nullVideo: { video: null },
      undefinedVideo: { video: undefined },
      other: { video: 42 },
      languages: { video, languages: ['ja'] },
      kind: { video, subtitleType: 'manual' },
      cursor: { video, cursor: 'next' },
    }),
  )('$name', ({ data }) => {
    expect(listVideoSubtitlesInputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.publicSchema), () => {
    const schema = listVideoSubtitlesInputSchema.toJSONSchema({ io: 'input' })
    expect(schema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      required: ['video'],
      properties: { video: { type: 'string' } },
    })
    expect(Object.keys(schema.properties ?? {})).toEqual(['video'])
  })
})
