import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { assert, describe, expect, it } from 'vitest'

import { prepareChannelInputs } from '#src/tools/channelBatch/prepareChannelInputs'
import { resolveChannelInfoOptions } from '#src/tools/channelInfo/inputFields'
import { getChannelInfoInputSchema as publicInput } from '#src/tools/getChannelInfo/schema/inputSchema'
import { getMyChannelInfoInputSchema as ownerInput } from '#src/tools/getMyChannelInfo/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { prepareChannelInputsSuite } from '#test/cases/unit/tools/channelBatch/prepareChannelInputs'

const cases = prepareChannelInputsSuite.cases
const validator = new AjvJsonSchemaValidator()
const validatePublic = validator.getValidator(
  publicInput['~standard'].jsonSchema.input({ target: 'draft-2020-12' }),
)
const validateOwner = validator.getValidator(
  ownerInput['~standard'].jsonSchema.input({ target: 'draft-2020-12' }),
)
const id = 'UCabcdefghijklmnopqrstuv'
const channels = ['@walk']

describe('channel detail inputs', () => {
  it(caseTitle(cases.defaults), () => {
    expect(validatePublic({ channels }).valid).toBe(true)
    expect(validateOwner({}).valid).toBe(true)
    for (const input of [publicInput.parse({ channels }), ownerInput.parse({})]) {
      expect(resolveChannelInfoOptions(input)).toStrictEqual({
        includeLocalizations: false,
        descriptionMaxChars: 500,
        includeDescription: true,
      })
    }
  })

  it.each(caseRows(cases.settings, { omit: 0, full: -1, short: 1 }))('$name', ({ data }) => {
    const options = { includeLocalizations: true, descriptionMaxChars: data }
    for (const input of [publicInput.parse({ channels, ...options }), ownerInput.parse(options)]) {
      expect(resolveChannelInfoOptions(input)).toStrictEqual({
        ...options,
        includeDescription: data !== 0,
      })
    }
  })

  it.each(
    caseRows(cases.invalid, {
      missing: {},
      empty: { channels: [] },
      scalar: { channels: id },
      tooMany: { channels: Array.from({ length: 51 }, () => id) },
      wrongType: { channels: [id, 5] },
      overrides: { channels: [{ channel: id, descriptionMaxChars: 1 }] },
      unknown: { channels, extra: true },
    }),
  )('$name', ({ data }) => {
    expect(publicInput.safeParse(data).success).toBe(false)
    expect(validatePublic(data).valid).toBe(false)
  })

  it.each(
    caseRows(cases.invalidOptions, {
      flag: { includeLocalizations: 'true' },
      missingFlag: { includeLocalizations: null },
      fraction: { descriptionMaxChars: 0.5 },
      negative: { descriptionMaxChars: -2 },
      unsafe: { descriptionMaxChars: Number.MAX_SAFE_INTEGER + 1 },
      stringLimit: { descriptionMaxChars: '10' },
      nullLimit: { descriptionMaxChars: null },
      extra: { language: 'en' },
    }),
  )('$name', ({ data }) => {
    expect(publicInput.safeParse({ channels, ...data }).success).toBe(false)
    expect(ownerInput.safeParse(data).success).toBe(false)
    expect(validatePublic({ channels, ...data }).valid).toBe(false)
    expect(validateOwner(data).valid).toBe(false)
  })

  it(caseTitle(cases.owner), () => {
    expect(ownerInput.safeParse({ channels }).success).toBe(false)
    expect(validateOwner({ channels }).valid).toBe(false)
  })
})

describe('prepareChannelInputs', () => {
  it(caseTitle(cases.normalize), () => {
    const inputs = [
      id,
      '@walk',
      'https://www.youtube.com/@walk/videos',
      'youtube.com/%40walk/shorts',
      'youtube.com/channel/' + id,
      'youtube.com/channel/' + id + '/streams',
      'youtube.com/@Walk/playlists',
      'https://www.youtube.com/@%E6%95%A3%E6%AD%A9',
      '京都散歩',
      'youtube.com/user/walk',
      'youtube.com/c/walk',
      '',
    ]
    const result = prepareChannelInputs(inputs)
    assert(result.ok)
    expect(result.data.channelIds).toStrictEqual([id])
    expect(result.data.handles).toStrictEqual(['@walk', '@Walk', '@散歩'])
    expect(result.data.entries.map(({ input }) => input)).toStrictEqual(inputs)
    const byId = { kind: 'id', channelId: id }
    const walk = { kind: 'handle', handle: '@walk' }
    expect(
      result.data.entries.map(({ reference }) =>
        reference.ok ? reference.data : reference.error.code,
      ),
    ).toStrictEqual([
      byId,
      walk,
      walk,
      walk,
      byId,
      byId,
      { kind: 'handle', handle: '@Walk' },
      { kind: 'handle', handle: '@散歩' },
      2009,
      2009,
      2009,
      2009,
    ])
  })

  it(caseTitle(cases.boundary), () => {
    const handles = Array.from({ length: 10 }, (_, i) => '@walk' + i)
    const inputs = [...handles, ...Array.from({ length: 40 }, () => 'youtube.com/@walk0')]
    const result = prepareChannelInputs(publicInput.parse({ channels: inputs }).channels)
    assert(result.ok)
    expect(result.data.handles).toStrictEqual(handles)
    expect(result.data.entries).toHaveLength(50)
  })

  it.each(caseRows(cases.overflow, { eleven: 11, more: 12 }))('$name', ({ data }) => {
    const handles = Array.from({ length: data - 1 }, (_, i) => '@walk' + i)
    const result = prepareChannelInputs([
      id,
      'display name',
      ...handles,
      'youtube.com/@new',
      '@walk0',
    ])
    assert(!result.ok)
    expect(result).not.toHaveProperty('data')
    expect(result.error).toMatchObject({
      code: 2016,
      level: 'info',
      params: { count: data, limit: 10 },
    })
    expect(result.error.message).toContain(String(data))
    expect(result.error.message).toContain('10')
    expect(result.error.message).toContain('Split')
    expect(result.error.message).not.toContain('@')
  })
})
