import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  type AddVideosToPlaylistInput,
  addVideosToPlaylistInputSchema,
} from '#src/tools/addVideosToPlaylist/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { addVideosToPlaylistInputSchemaSuite } from '#test/cases/unit/tools/addVideosToPlaylist/schema/inputSchema'

const cases = addVideosToPlaylistInputSchemaSuite.cases
const publicInput = addVideosToPlaylistInputSchema['~standard'].jsonSchema.input({
  target: 'draft-2020-12',
})
const validatePublicInput = new AjvJsonSchemaValidator().getValidator(publicInput)
const playlist = 'PLexample'
const video = '01234567890'

describe('addVideosToPlaylistInputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      one: { playlist, videos: [video] },
      ten: { playlist, videos: Array<string>(10).fill(video) },
      originalValues: {
        playlist: ' https://www.youtube.com/playlist?list=PLexample ',
        videos: [video, 'https://youtu.be/abcdefghijk', '', ' not a video ', video],
      },
      emptyDestination: { playlist: '', videos: [video] },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(true)
    expect(addVideosToPlaylistInputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      missingPlaylist: { videos: [video] },
      missingVideos: { playlist },
      nullPlaylist: { playlist: null, videos: [video] },
      numberPlaylist: { playlist: 1, videos: [video] },
      nullVideos: { playlist, videos: null },
      singleString: { playlist, videos: video },
      emptyArray: { playlist, videos: [] },
      eleven: { playlist, videos: Array<string>(11).fill(video) },
      nullElement: { playlist, videos: [video, null] },
      numberElement: { playlist, videos: [1] },
      objectElement: { playlist, videos: [{ video }] },
      nestedArray: { playlist, videos: [[video]] },
      unknownKey: { playlist, videos: [video], extra: true },
      nullInput: null,
      arrayInput: [playlist, video],
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(false)
    expect(addVideosToPlaylistInputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.parsedType), () => {
    expectTypeOf<AddVideosToPlaylistInput>().toEqualTypeOf<{
      playlist: string
      videos: string[]
    }>()
  })
})
