import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { ZodError } from 'zod'

import { success } from '#src/result/index'
import { resolveSubscriptionPageRequest } from '#src/tools/listMySubscriptions/resolveSubscriptionPageRequest'
import {
  type ListMySubscriptionsInput,
  listMySubscriptionsInputSchema,
} from '#src/tools/listMySubscriptions/schema/inputSchema'
import {
  decodeSubscriptionCursor,
  encodeSubscriptionCursor,
  type SubscriptionCursorPayload,
} from '#src/tools/listMySubscriptions/subscriptionCursorCodec'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { resolveSubscriptionPageRequestSuite } from '#test/cases/unit/tools/listMySubscriptions/resolveSubscriptionPageRequest'

const cases = resolveSubscriptionPageRequestSuite.cases
const validate = new AjvJsonSchemaValidator().getValidator(
  listMySubscriptionsInputSchema['~standard'].jsonSchema.input({ target: 'draft-2020-12' }),
)
const payload = {
  version: 1,
  tool: 'list-my-subscriptions',
  channelId: 'UC0123456789012345678901',
  order: 'activity',
  pageSize: 1,
  descriptionMaxChars: -1,
  pageToken: ' +/次=',
} satisfies SubscriptionCursorPayload
const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')

describe('subscription inputs and cursors', () => {
  it(caseTitle(cases.valid), () => {
    expectTypeOf<{ cursor: string; pageSize: number }>().not.toExtend<ListMySubscriptionsInput>()
    const defaults = { order: 'relevance', pageSize: 50, descriptionMaxChars: 500 }
    expect(resolveSubscriptionPageRequest({})).toStrictEqual(success(defaults))
    for (const input of [
      {},
      defaults,
      { order: 'alphabetical', pageSize: 1, descriptionMaxChars: 0 },
      { order: 'activity', descriptionMaxChars: -1 },
      { cursor: encoded },
    ]) {
      expect(listMySubscriptionsInputSchema.parse(input)).toStrictEqual(input)
      expect(validate(input).valid).toBe(true)
    }
    expect(listMySubscriptionsInputSchema.safeParse({ pageSize: undefined }).success).toBe(false)
    expect(listMySubscriptionsInputSchema.safeParse({ cursor: undefined }).success).toBe(false)
  })

  it.each(
    caseRows(cases.invalid, {
      zero: { pageSize: 0 },
      over: { pageSize: 51 },
      fraction: { pageSize: 2.5 },
      stringSize: { pageSize: '1' },
      unread: { order: 'unread' },
      negative: { descriptionMaxChars: -2 },
      unsafe: { descriptionMaxChars: Number.MAX_SAFE_INTEGER + 1 },
      nullValue: { descriptionMaxChars: null },
      unknown: { channelId: payload.channelId },
      order: { cursor: encoded, order: 'relevance' },
      size: { cursor: encoded, pageSize: 50 },
      text: { cursor: encoded, descriptionMaxChars: 0 },
      cursor: { cursor: null },
    }),
  )('$name', ({ data }) => {
    expect(listMySubscriptionsInputSchema.safeParse(data).success).toBe(false)
    expect(validate(data).valid).toBe(false)
  })

  it(caseTitle(cases.roundTrip), () => {
    const cursor = encodeSubscriptionCursor(payload)
    expect(cursor).toBe(encoded)
    expect(decodeSubscriptionCursor(cursor)).toStrictEqual(success(payload))
    expect(resolveSubscriptionPageRequest({ cursor })).toStrictEqual(
      success({
        cursorChannelId: payload.channelId,
        order: 'activity',
        pageSize: 1,
        descriptionMaxChars: -1,
        pageToken: payload.pageToken,
      }),
    )
  })

  it.each(
    caseRows(cases.fields, {
      version: { ...payload, version: 2 },
      tool: { ...payload, tool: 'search-youtube' },
      id: { ...payload, channelId: 'bad' },
      missing: { ...payload, descriptionMaxChars: undefined },
      token: { ...payload, pageToken: '' },
      text: { ...payload, descriptionMaxChars: -2 },
      order: { ...payload, order: 'unread' },
      size: { ...payload, pageSize: 51 },
      extra: { ...payload, totalResults: 20 },
    }),
  )('$name', ({ data }) => {
    expect(() => encodeSubscriptionCursor(data as SubscriptionCursorPayload)).toThrow(ZodError)
    const cursor = Buffer.from(JSON.stringify(data)).toString('base64url')
    expect(resolveSubscriptionPageRequest({ cursor })).toMatchObject({
      ok: false,
      error: { code: 2017 },
    })
  })

  it.each(
    caseRows(cases.encoding, {
      empty: '',
      punctuation: '!',
      badJson: Buffer.from('{').toString('base64url'),
      padding: encoded + '=',
      whitespace: Buffer.from(JSON.stringify(payload) + ' ').toString('base64url'),
      order: Buffer.from(
        JSON.stringify(Object.fromEntries(Object.entries(payload).reverse())),
      ).toString('base64url'),
    }),
  )('$name', ({ data }) => {
    const result = resolveSubscriptionPageRequest({ cursor: data })
    expect(result).toMatchObject({ ok: false, error: { code: 2017 } })
    expect(result).not.toHaveProperty('data')
  })
})
