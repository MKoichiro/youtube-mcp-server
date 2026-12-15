import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, it } from 'vitest'

import { listConnectedChannelsOutputSchema } from '#src/tools/listConnectedChannels/schema/structuredContentSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { listConnectedChannelsOutputSchemaSuite } from '#test/cases/unit/tools/listConnectedChannels/schema/structuredContentSchema'

const cases = listConnectedChannelsOutputSchemaSuite.cases
const validatePublicOutput = new AjvJsonSchemaValidator().getValidator(
  listConnectedChannelsOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const first = { channelId: 'UC' + 'a'.repeat(22), channelTitle: 'Study' }
const second = { channelId: 'UC' + 'b'.repeat(22), channelTitle: null }
const empty = { activeChannelId: null, channels: [] }
const list = { activeChannelId: second.channelId, channels: [first, second] }
const error = { code: 3006, message: 'Invalid YouTube API response.' }

describe('listConnectedChannelsOutputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      empty,
      sameTitle: { ...list, channels: [first, { ...second, channelTitle: first.channelTitle }] },
      missingTitle: list,
      partialFailure: { ...list, error },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(true)
    expect(listConnectedChannelsOutputSchema.parse(data)).toStrictEqual(data)
  })

  it(caseTitle(cases.required), () => {
    const result = structuredClone({ ...list, error })
    const sections: Record<string, unknown>[] = [result, ...result.channels, result.error]
    for (const fields of sections) {
      for (const [key, value] of Object.entries(fields)) {
        if (key === 'error') {
          continue
        }
        delete fields[key]
        expect(validatePublicOutput(result).valid, key).toBe(false)
        expect(listConnectedChannelsOutputSchema.safeParse(result).success, key).toBe(false)
        fields[key] = value
      }
    }
  })

  it.each(
    caseRows(cases.invalidShape, {
      nullChannels: { ...list, channels: null },
      invalidSelection: { ...list, activeChannelId: 'a b' },
      clientConfig: { ...list, clientConfig: {} },
      nullRow: { ...list, channels: [null, second] },
      emptyId: { ...list, channels: [{ ...first, channelId: '' }, second] },
      blankTitle: { ...list, channels: [{ ...first, channelTitle: '  ' }, second] },
      numericTitle: { ...list, channels: [{ ...first, channelTitle: 42 }, second] },
      displayName: { ...list, channels: [first, { ...second, displayName: 'Saved' }] },
      token: { ...list, channels: [first, { ...second, refreshToken: 'example-token' }] },
      isActive: { ...list, channels: [first, { ...second, isActive: true }] },
      nullError: { ...list, error: null },
      fractionalCode: { ...list, error: { ...error, code: 3006.5 } },
      invalidMessage: { ...list, error: { ...error, message: null } },
      internalError: { ...list, error: { ...error, cause: 'internal' } },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(listConnectedChannelsOutputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.inconsistent, {
      duplicate: { ...list, channels: [first, second, { ...first, channelTitle: 'Changed' }] },
      noSelection: { ...list, activeChannelId: null },
      unknownSelection: { ...list, channels: [first] },
      emptyWithSelection: { ...empty, activeChannelId: first.channelId },
      emptyWithError: { ...empty, error },
      undefinedError: { ...list, error: undefined },
    }),
  )('$name', ({ data }) => {
    expect(listConnectedChannelsOutputSchema.safeParse(data).success).toBe(false)
  })
})
