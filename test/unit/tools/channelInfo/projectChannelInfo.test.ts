import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, it } from 'vitest'

import { resolveChannelInfoOptions } from '#src/tools/channelInfo/inputFields'
import { projectChannelInfo, projectMyChannelInfo } from '#src/tools/channelInfo/projectChannelInfo'
import { getChannelInfoOutputSchema as publicOutput } from '#src/tools/getChannelInfo/schema/structuredContentSchema'
import { getMyChannelInfoOutputSchema as ownerOutput } from '#src/tools/getMyChannelInfo/schema/structuredContentSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { projectChannelInfoSuite } from '#test/cases/unit/tools/channelInfo/projectChannelInfo'

const cases = projectChannelInfoSuite.cases
const validator = new AjvJsonSchemaValidator()
const validatePublic = validator.getValidator(
  publicOutput['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const validateOwner = validator.getValidator(
  ownerOutput['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const id = 'UCabcdefghijklmnopqrstuv'
const base = {
  id,
  snippet: {
    title: '京都散歩',
    country: 'JP',
    defaultLanguage: 'ja',
    publishedAt: '2020-01-01T00:00:00Z',
    thumbnails: { medium: { url: 'https://example.com/icon.jpg', width: 88, height: null } },
  },
  brandingSettings: {
    channel: { keywords: '京都 "Japan Travel"  散歩', unsubscribedTrailer: 'KyotoWalk01' },
    image: { bannerExternalUrl: 'https://example.com/banner.jpg' },
  },
  statistics: {
    subscriberCount: '12000',
    hiddenSubscriberCount: true,
    videoCount: '0',
    viewCount: '18446744073709551615',
  },
  topicDetails: { topicCategories: ['https://example.com/travel'] },
  contentDetails: { relatedPlaylists: { uploads: 'UUabcdefghijklmnopqrstuv', likes: 'LL' } },
  status: {
    privacyStatus: 'public',
    madeForKids: true,
    longUploadsStatus: 'allowed',
    selfDeclaredMadeForKids: false,
  },
}
const options = resolveChannelInfoOptions({ descriptionMaxChars: 0 })
const details = projectChannelInfo(base, options)
const owner = projectMyChannelInfo(base, options)
const entry = { input: id, result: details, error: null }

describe('channel projections', () => {
  it(caseTitle(cases.visibility), () => {
    expect(details).toStrictEqual({
      channelId: id,
      channelUrl: 'https://www.youtube.com/channel/' + id,
      ...base.snippet,
      statistics: { ...base.statistics, subscriberCount: null },
      ...base.brandingSettings.channel,
      ...base.brandingSettings.image,
      ...base.topicDetails,
      relatedPlaylists: { uploads: 'UUabcdefghijklmnopqrstuv' },
      status: { privacyStatus: 'public', madeForKids: true },
    })
    expect(owner).toStrictEqual({
      ...details,
      statistics: base.statistics,
      ownerOnly: {
        longUploadsStatus: 'allowed',
        selfDeclaredMadeForKids: false,
        likedVideosPlaylistId: 'LL',
      },
    })
    const output = { results: [entry] }
    expect(publicOutput.parse(output)).toStrictEqual(output)
    expect(validatePublic(output).valid).toBe(true)
    expect(ownerOutput.parse(owner)).toStrictEqual(owner)
    expect(validateOwner(owner).valid).toBe(true)
    expect(validatePublic({ results: [{ ...entry, result: owner }] }).valid).toBe(false)
  })

  it(caseTitle(cases.translations), () => {
    const prefix = '散'.repeat(500)
    const channel = {
      id,
      snippet: { description: prefix + '歩' },
      localizations: { en: { title: 'Walk', description: 'a'.repeat(500) }, fr: {} },
    }
    const result = projectChannelInfo(
      channel,
      resolveChannelInfoOptions({ includeLocalizations: true }),
    )
    expect(result).toMatchObject({
      description: prefix,
      descriptionTruncated: true,
      localizations: {
        en: { title: 'Walk', description: 'a'.repeat(500), descriptionTruncated: false },
        fr: { title: null, description: null, descriptionTruncated: false },
      },
    })
    expect(projectChannelInfo(channel, options)).not.toHaveProperty('localizations')
    expect(
      publicOutput.parse({ results: [{ ...entry, result }] }).results[0]?.result,
    ).toStrictEqual(result)
  })

  const start = 'e\u0301👨‍👩‍👧'
  const text = start + ' \nend'
  it.each(
    caseRows(cases.limits, {
      full: { limit: -1, text, expected: { description: text, descriptionTruncated: false } },
      short: { limit: 2, text, expected: { description: start, descriptionTruncated: true } },
      none: { limit: 0, text, expected: {} },
      empty: { limit: 5, text: '', expected: { description: '', descriptionTruncated: false } },
    }),
  )('$name', ({ data }) => {
    const snippet = { title: 'Title', description: data.text }
    const result = projectChannelInfo(
      { ...base, snippet: { ...base.snippet, ...snippet }, localizations: { en: snippet } },
      resolveChannelInfoOptions({ descriptionMaxChars: data.limit, includeLocalizations: true }),
    )
    const expected = { title: 'Title', ...data.expected }
    expect(result).toStrictEqual({ ...details, ...expected, localizations: { en: expected } })
    expect(validatePublic({ results: [{ ...entry, result }] }).valid).toBe(true)
  })

  it(caseTitle(cases.optional), () => {
    const channel = { id, contentDetails: { relatedPlaylists: { likes: '' } } }
    const result = projectMyChannelInfo(
      channel,
      resolveChannelInfoOptions({ includeLocalizations: true }),
    )
    expect(result).toStrictEqual({
      channelId: id,
      channelUrl: details.channelUrl,
      title: null,
      description: null,
      descriptionTruncated: false,
      publishedAt: null,
      country: null,
      defaultLanguage: null,
      thumbnails: {},
      bannerExternalUrl: null,
      unsubscribedTrailer: null,
      topicCategories: [],
      keywords: null,
      localizations: {},
      statistics: {
        subscriberCount: null,
        hiddenSubscriberCount: null,
        videoCount: null,
        viewCount: null,
      },
      relatedPlaylists: { uploads: null },
      status: { privacyStatus: null, madeForKids: null },
      ownerOnly: {
        longUploadsStatus: null,
        selfDeclaredMadeForKids: null,
        likedVideosPlaylistId: null,
      },
    })
    expect(ownerOutput.parse(result)).toStrictEqual(result)
    expect(projectMyChannelInfo(channel, options)).not.toHaveProperty('localizations')
  })

  it.each(
    caseRows(cases.invalid, {
      owner: { result: owner },
      hidden: { result: { ...details, statistics: base.statistics } },
      description: { result: { ...details, description: 'text' } },
      flag: { result: { ...details, descriptionTruncated: false } },
      translated: {
        result: { ...details, localizations: { ja: { title: 'test', description: null } } },
      },
      nullText: { result: { ...details, description: null, descriptionTruncated: true } },
      url: { result: { ...details, channelUrl: 'https://www.youtube.com/channel/other' } },
      count: { result: { ...details, statistics: { ...details.statistics, videoCount: 1 } } },
      both: { error: { code: 3006, message: 'Invalid' } },
      neither: { result: null },
    }),
  )('$name', ({ data }) => {
    const output = { results: [{ ...entry, ...data }] }
    expect(publicOutput.safeParse(output).success).toBe(false)
  })

  it(caseTitle(cases.ownerContract), () => {
    for (const value of [
      details,
      { ...owner, ownerOnly: {} },
      { ...owner, description: 'no flag' },
    ]) {
      expect(ownerOutput.safeParse(value).success).toBe(false)
      expect(validateOwner(value).valid).toBe(false)
    }
  })
})
