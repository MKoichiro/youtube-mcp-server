import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, it } from 'vitest'

import { projectSubscriber } from '#src/tools/subscriptions/projectSubscriber'
import { projectSubscription } from '#src/tools/subscriptions/projectSubscription'
import { subscriberSchema, subscriptionSchema } from '#src/tools/subscriptions/subscriptionSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { projectSubscriptionSuite } from '#test/cases/unit/tools/subscriptions/projectSubscription'

const cases = projectSubscriptionSuite.cases
const resourceId = { kind: 'youtube#channel', channelId: 'UCabcdefghijklmnopqrstuv' } as const
const base = {
  id: 'registration-1',
  snippet: { resourceId, channelId: 'UC0123456789012345678901' },
}
const title = '京都散歩'
const description = '京👩‍👩‍👦散歩'
const subscriber = { channelId: base.snippet.channelId, title: 'Personal', description: '春の京都' }
const item = {
  ...base,
  snippet: { ...base.snippet, title, description, publishedAt: '2025-03-01T12:00:00Z' },
  subscriberSnippet: subscriber,
  contentDetails: { totalItemCount: 0, newItemCount: 1, activityType: 'all' },
}

describe('subscription projections', () => {
  it(caseTitle(cases.roles), () => {
    const result = projectSubscription(item, 2)
    expect(result).toStrictEqual({
      subscriptionId: base.id,
      channelId: resourceId.channelId,
      channelUrl: 'https://www.youtube.com/channel/' + resourceId.channelId,
      channelTitle: title,
      description: '京👩‍👩‍👦',
      descriptionTruncated: true,
      thumbnails: {},
      subscribedAt: '2025-03-01T12:00:00Z',
      totalItemCount: 0,
      hasNewContent: true,
      activityType: 'all',
    })
    const owner = projectSubscriber(item.subscriberSnippet, 2)
    expect(owner).toStrictEqual({
      title: 'Personal',
      description: '春の',
      descriptionTruncated: true,
      thumbnails: {},
    })
    expect(subscriptionSchema.parse(result)).toStrictEqual(result)
    expect(subscriberSchema.parse(owner)).toStrictEqual(owner)
  })

  it(caseTitle(cases.missing), () => {
    expect(projectSubscription(base, -1)).toStrictEqual({
      subscriptionId: base.id,
      channelId: resourceId.channelId,
      channelUrl: 'https://www.youtube.com/channel/' + resourceId.channelId,
      channelTitle: null,
      description: null,
      descriptionTruncated: false,
      thumbnails: {},
      subscribedAt: null,
      totalItemCount: null,
      hasNewContent: null,
      activityType: null,
    })
    expect(projectSubscriber(undefined, 500)).toBeNull()
    expect(projectSubscriber({ channelId: base.snippet.channelId, thumbnails: {} }, 500)).toBeNull()
    expect(projectSubscriber({ description: 'unused' }, 0)).toBeNull()
    expect(projectSubscriber({ title: '', description: '' }, -1)).toStrictEqual({
      title: '',
      description: '',
      descriptionTruncated: false,
      thumbnails: {},
    })
  })

  it.each(
    caseRows(cases.flags, {
      zero: { newItemCount: 0, activityType: 'uploads', flag: false, activity: 'uploads' },
      one: { newItemCount: 1, activityType: 'all', flag: true, activity: 'all' },
      unknown: { newItemCount: 2, activityType: 'future', flag: null, activity: null },
      empty: { newItemCount: null, activityType: null, flag: null, activity: null },
    }),
  )('$name', ({ data }) => {
    const { newItemCount, activityType } = data
    const result = projectSubscription(
      { ...base, contentDetails: { newItemCount, activityType } },
      500,
    )
    expect(result.hasNewContent).toBe(data.flag)
    expect(result.activityType).toBe(data.activity)
  })

  it(caseTitle(cases.contract), () => {
    const validator = new AjvJsonSchemaValidator()
    const result = projectSubscription(item, 0)
    const owner = projectSubscriber(subscriber, 0)
    expect(projectSubscription(item, -1)).toMatchObject({
      description,
      descriptionTruncated: false,
    })
    expect(projectSubscriber(subscriber, -1)).toMatchObject({
      description: subscriber.description,
      descriptionTruncated: false,
    })
    for (const [schema, value] of [
      [subscriptionSchema, result],
      [subscriberSchema, owner],
    ] as const) {
      const validate = validator.getValidator(
        schema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
      )
      expect(value).not.toHaveProperty('description')
      expect(value).not.toHaveProperty('descriptionTruncated')
      expect(schema.parse(value)).toStrictEqual(value)
      expect(validate(value).valid).toBe(true)
      for (const extra of [
        { description: '' },
        { descriptionTruncated: false },
        { description: null, descriptionTruncated: true },
        { unknown: true },
      ]) {
        const bad = { ...value, ...extra }
        expect(schema.safeParse(bad).success).toBe(false)
        expect(validate(bad).valid).toBe(false)
      }
    }
    expect(subscriptionSchema.safeParse({ ...result, channelUrl: 'wrong' }).success).toBe(false)
  })
})
