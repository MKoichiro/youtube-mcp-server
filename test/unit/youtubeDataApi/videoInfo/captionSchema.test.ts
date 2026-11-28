import { describe, expect, it } from 'vitest'

import { captionSchema } from '#src/youtubeDataApi/videoInfo/videoValueSchemas'
import { caseRows } from '#test/cases/helpers'
import { captionSchemaSuite } from '#test/cases/unit/youtubeDataApi/videoInfo/captionSchema'

const cases = captionSchemaSuite.cases

// Define expected descriptions from the acceptance criteria independently of the production schema.
const invalidValueMessage = 'Expected "true", "false", or null'

describe('captionSchema', () => {
  // Convert each of the two API string values into its corresponding boolean.
  it.each(
    caseRows(cases.validCaption, {
      trueString: { caption: 'true', expected: true },
      falseString: { caption: 'false', expected: false },
    }),
  )('$name', ({ data: { caption, expected } }) => {
    expect(captionSchema.safeParse(caption)).toEqual({ success: true, data: expected })
  })

  // Preserve missing input here and test whole-video normalization to null separately.
  it.each(
    caseRows(cases.absentCaption, {
      undefined: undefined,
      null: null,
    }),
  )('$name', ({ data: caption }) => {
    expect(captionSchema.safeParse(caption)).toEqual({ success: true, data: caption })
  })

  // Reject booleans and alternative spellings rather than coercing values outside the two accepted strings.
  it.each(
    caseRows(cases.invalidValue, {
      booleanTrue: true,
      booleanFalse: false,
      capitalized: 'True',
      uppercase: 'FALSE',
      empty: '',
      surroundingSpace: ' true ',
      numericString: '1',
      number: 1,
    }),
  )('$name', ({ data: caption }) => {
    const result = captionSchema.safeParse(caption)

    expect(result.success).toBe(false)
    if (result.success) {
      throw new Error('Expected an invalid caption value')
    }

    // This component validates caption itself, so its issue path is always the empty array.
    const details = result.error.issues.map(({ path, message }) => ({ path, message }))
    expect(details).toEqual([{ path: [], message: invalidValueMessage }])
  })
})
