import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, it } from 'vitest'

import { listConnectedChannelsInputSchema } from '#src/tools/listConnectedChannels/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { listConnectedChannelsInputSchemaSuite } from '#test/cases/unit/tools/listConnectedChannels/schema/inputSchema'

const cases = listConnectedChannelsInputSchemaSuite.cases
const validatePublicInput = new AjvJsonSchemaValidator().getValidator(
  listConnectedChannelsInputSchema['~standard'].jsonSchema.input({ target: 'draft-2020-12' }),
)

describe('listConnectedChannelsInputSchema', () => {
  it(caseTitle(cases.empty), () => {
    expect(validatePublicInput({}).valid).toBe(true)
    expect(listConnectedChannelsInputSchema.parse({})).toStrictEqual({})
  })

  it.each(
    caseRows(cases.rejected, {
      selection: { activeChannelId: 'UCabcdefghijklmnopqrstuv' },
      pagination: { cursor: 'next' },
      unknown: { extra: false },
      array: [],
      nullInput: null,
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(false)
    expect(listConnectedChannelsInputSchema.safeParse(data).success).toBe(false)
  })
})
