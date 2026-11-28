import { assert, describe, expect, it, vi } from 'vitest'
import { ZodError } from 'zod'

import { AppError } from '#src/errors/index'
import { parseSubtitleInfo } from '#src/ytDlp/subtitles/parseSubtitleInfo'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseSubtitleInfoSuite } from '#test/cases/unit/ytDlp/subtitles/parseSubtitleInfo'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = parseSubtitleInfoSuite.cases
const videoId = '12345678901'

/**
 * Parse fixture data for the test video. Fixtures use fictitious URLs in place of signed URLs.
 *
 * @param data - JSON-serializable listing value.
 * @returns The subtitle parser's success or failure result.
 * @throws If the input cannot be serialized as JSON.
 */
const parse = (data: unknown) => parseSubtitleInfo(JSON.stringify(data), videoId)

/**
 * Extract a successfully parsed subtitle listing.
 *
 * @param data - JSON-serializable listing value expected to be valid.
 * @returns The validated subtitle data.
 * @throws If serialization fails or the listing fails validation.
 */
const parseSuccess = (data: unknown) => {
  const result = parse(data)
  assert(result.ok)
  return result.data
}

/**
 * Check the failure details for an invalid listing.
 *
 * @param result - Result returned by parseSubtitleInfo.
 * @returns The checked application error.
 * @throws If the listing succeeds or its diagnostic fields differ from the expected failure.
 */
const expectInvalidList = (result: ReturnType<typeof parseSubtitleInfo>) => {
  const error = expectFailureResult(result)
  expect(error).toBeInstanceOf(AppError)
  expect(error.name).toBe('TRANSCRIPT_LIST_INVALID')
  expect(error.code).toBe(3103)
  expect(error.params).toStrictEqual({})
  return error
}

describe('parseSubtitleInfo', () => {
  it(caseTitle(cases.candidates), () => {
    const subtitles = {
      ja: [{ ext: 'vtt', url: 'https://example.com/manual-ja.vtt' }],
      en: [
        { ext: 'srt', url: 'https://example.com/manual-en.srt' },
        { ext: 'vtt', url: 'https://example.com/manual-en.vtt', protocol: 'https' },
      ],
    }
    const automaticCaptions = {
      en: [
        { ext: 'vtt', url: 'https://example.com/automatic.vtt' },
        { ext: 'vtt', url: 'https://example.com/automatic.vtt?tlang=ja' },
      ],
    }
    const result = parse({
      id: videoId,
      live_status: 'not_live',
      is_live: false,
      subtitles,
      automatic_captions: automaticCaptions,
    })

    expect(result).toStrictEqual({
      ok: true,
      data: {
        id: videoId,
        live_status: 'not_live',
        is_live: false,
        subtitles,
        automatic_captions: automaticCaptions,
      },
    })
    assert(result.ok)
    expect(Object.keys(result.data.subtitles ?? {})).toEqual(['ja', 'en'])
  })

  it(caseTitle(cases.downloadSettings), () => {
    const data = {
      id: videoId,
      http_headers: { 'Accept-Language': 'ja', 'User-Agent': 'Example' },
      subtitles: {
        ja: [
          { ext: 'vtt', http_headers: { 'Accept-Language': 'en' }, impersonate: true },
          { ext: 'srt', http_headers: {}, impersonate: false },
          { ext: 'vtt' },
        ],
      },
      automatic_captions: {
        en: [
          { ext: 'vtt', impersonate: 'chrome' },
          { ext: 'vtt', impersonate: ['safari', 'chrome'] },
          { ext: 'vtt', http_headers: null, impersonate: null },
        ],
      },
    }

    expect(parseSuccess(data)).toStrictEqual(data)
  })

  it(caseTitle(cases.nullVideoHeaders), () => {
    const data = {
      id: videoId,
      http_headers: null,
      subtitles: { en: [{ ext: 'vtt', http_headers: { Accept: 'text/vtt' } }] },
    }

    expect(parseSuccess(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.invalidDownloadSettings, {
      videoHeaderValue: { http_headers: { Accept: 1 } },
      formatHeaderValue: { subtitles: { en: [{ ext: 'vtt', http_headers: { Accept: null } }] } },
      headerArray: { http_headers: ['Accept', 'text/vtt'] },
      invalidTarget: { subtitles: { en: [{ ext: 'vtt', impersonate: 1 }] } },
      mixedTargets: {
        automatic_captions: { en: [{ ext: 'vtt', impersonate: ['chrome', false] }] },
      },
    }),
  )('$name', ({ data }) => {
    expect(expectInvalidList(parse({ id: videoId, ...data })).cause).toBeInstanceOf(ZodError)
  })

  it(caseTitle(cases.unrelatedFields), () => {
    expect(
      parseSuccess({
        id: videoId,
        title: 'Video title',
        subtitles: {
          en: [{ ext: 'vtt', url: 'https://example.com/manual.vtt', name: 'English' }],
        },
      }),
    ).toStrictEqual({
      id: videoId,
      subtitles: { en: [{ ext: 'vtt', url: 'https://example.com/manual.vtt' }] },
    })
  })

  it(caseTitle(cases.missingLists), () => {
    const info = parseSuccess({ id: videoId })
    expect(info).toStrictEqual({ id: videoId })
    expect(Object.hasOwn(info, 'subtitles')).toBe(false)
    expect(Object.hasOwn(info, 'automatic_captions')).toBe(false)
  })

  it(caseTitle(cases.emptyLists), () => {
    expect(parseSuccess({ id: videoId, subtitles: {}, automatic_captions: {} })).toStrictEqual({
      id: videoId,
      subtitles: {},
      automatic_captions: {},
    })
  })

  it(caseTitle(cases.emptyFormats), () => {
    expect(parseSuccess({ id: videoId, subtitles: { en: [] } })).toStrictEqual({
      id: videoId,
      subtitles: { en: [] },
    })
  })

  it.each(
    caseRows(cases.optionalValues, {
      omitted: { id: videoId, subtitles: { en: [{ ext: 'vtt' }] } },
      null: {
        id: videoId,
        live_status: null,
        is_live: null,
        subtitles: { en: [{ ext: 'vtt', url: null, protocol: null }] },
      },
    }),
  )('$name', ({ data }) => {
    expect(parseSuccess(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.liveStates, {
      live: { live_status: 'is_live', is_live: true },
      archive: { live_status: 'was_live', is_live: false },
    }),
  )('$name', ({ data }) => {
    expect(parseSuccess({ id: videoId, ...data })).toStrictEqual({ id: videoId, ...data })
  })

  it(caseTitle(cases.invalidJson), () => {
    expect(expectInvalidList(parseSubtitleInfo('{', videoId)).cause).toBeInstanceOf(SyntaxError)
  })

  it(caseTitle(cases.unexpectedException), () => {
    const cause = new TypeError('unexpected parser failure')
    using parseJson = vi.spyOn(JSON, 'parse')
    parseJson.mockImplementationOnce(() => {
      throw cause
    })
    let thrown: unknown
    try {
      parseSubtitleInfo('{}', videoId)
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBe(cause)
  })

  it.each(caseRows(cases.invalidDocument, { null: null, array: [], primitive: 1 }))(
    '$name',
    ({ data }) => {
      expect(expectInvalidList(parse(data)).cause).toBeInstanceOf(ZodError)
    },
  )

  it.each(
    caseRows(cases.invalidId, {
      missing: {},
      short: { id: '1234567890' },
      invalidCharacter: { id: '1234567890!' },
    }),
  )('$name', ({ data }) => {
    expect(expectInvalidList(parse(data)).cause).toBeInstanceOf(ZodError)
  })

  it(caseTitle(cases.unexpectedId), () => {
    const error = expectInvalidList(parse({ id: '10987654321' }))
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it.each(
    caseRows(cases.invalidLists, {
      manualNull: { subtitles: null },
      automaticNull: { automatic_captions: null },
      collectionArray: { subtitles: [] },
      emptyTag: { automatic_captions: { '': [] } },
      formatsObject: { subtitles: { en: {} } },
      nullFormat: { automatic_captions: { en: [null] } },
    }),
  )('$name', ({ data }) => {
    expect(expectInvalidList(parse({ id: videoId, ...data })).cause).toBeInstanceOf(ZodError)
  })

  it.each(
    caseRows(cases.invalidFormat, {
      missingExtension: {},
      emptyExtension: { ext: '' },
      invalidExtension: { ext: 1 },
      emptyUrl: { ext: 'vtt', url: '' },
      invalidUrl: { ext: 'vtt', url: 1 },
      invalidProtocol: { ext: 'vtt', protocol: true },
    }),
  )('$name', ({ data }) => {
    expect(
      expectInvalidList(parse({ id: videoId, subtitles: { en: [data] } })).cause,
    ).toBeInstanceOf(ZodError)
  })

  it.each(
    caseRows(cases.invalidLiveState, {
      status: { live_status: 1 },
      flag: { is_live: 'false' },
    }),
  )('$name', ({ data }) => {
    expect(expectInvalidList(parse({ id: videoId, ...data })).cause).toBeInstanceOf(ZodError)
  })
})
