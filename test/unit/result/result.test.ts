import { describe, expect, it } from 'vitest'

import { type MessageParams } from '#lib/message'
import { AppError, type AppErrorArgs } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { resultSuite } from '#test/cases/unit/result/result'

const cases = resultSuite.cases

describe('success', () => {
  // falsy な値も有効な成功値であり，欠損扱いへ変換したり error を加えたりしない．
  it.each(
    caseRows(cases.successfulValue, {
      zero: 0,
      false: false,
      emptyString: '',
      null: null,
      undefined: undefined,
    }),
  )('$name', ({ data: data }) => {
    expect(success(data)).toStrictEqual({ ok: true, data })
  })

  // 呼び出し元が持つオブジェクトを複製しない契約を，参照の同一性で確認する．
  it(caseTitle(cases.successReference), () => {
    const data = Object.freeze({ videoId: 'dQw4w9WgXcQ', thumbnails: Object.freeze([]) })
    const result = success(data)

    expect(result).toStrictEqual({ ok: true, data })
    expect(result.data).toBe(data)
  })
})

describe('failure', () => {
  // 失敗を検出した場所と元例外の情報を保ち，結果生成ヘルパーのフレームを診断位置にしない．
  it(caseTitle(cases.classifiedFailure), () => {
    const cause = new Error('original connection failure')
    const causeStack = cause.stack
    const params = { timeoutMs: 10_000 }
    const detectFailure = () => failure('YOUTUBE_TIMEOUT', { params, cause })
    const result = detectFailure()

    expect(result).toStrictEqual({ ok: false, error: result.error })
    expect(result.error).toBeInstanceOf(AppError)
    expect(result.error.name).toBe('YOUTUBE_TIMEOUT')
    expect(result.error.code).toBe(3001)
    expect(result.error.level).toBe('warn')
    expect(result.error.message).toBe('YouTube API request timed out after 10000 ms.')
    expect(result.error.params).toBe(params)
    expect(result.error.cause).toBe(cause)
    expect(cause.message).toBe('original connection failure')
    expect(cause.stack).toBe(causeStack)
    expect(result.error.stack?.split('\n')[1]).toContain('detectFailure')
    expect(result.error.stack).not.toContain('at failure ')
    expect(result.error.stack).not.toContain('at new AppError')
  })

  // 固定文言の失敗では options が不要で，省略した cause のプロパティも作らない．
  it(caseTitle(cases.fixedFailure), () => {
    const result = failure('INPUT_INVALID_VIDEO')

    expect(result.error.name).toBe('INPUT_INVALID_VIDEO')
    expect(result.error.params).toEqual({})
    expect(result.error.cause).toBeUndefined()
    expect(Object.hasOwn(result.error, 'cause')).toBe(false)
  })

  // 任意の診断情報は，直接の AppError 生成と同じ条件で受け取り，参照を維持する．
  const cause = new Error('original validation failure')
  const params = {
    details: [{ path: '$.items.0.snippet.title', message: 'Expected a string or null' }],
  }
  it.each(
    caseRows(cases.optionalFailureDetails, {
      omittedOptions: {
        args: ['YOUTUBE_RESPONSE_INVALID'],
        expectedParams: undefined,
        expectedCause: undefined,
      },
      undefinedOptions: {
        args: ['YOUTUBE_RESPONSE_INVALID', undefined],
        expectedParams: undefined,
        expectedCause: undefined,
      },
      causeOnly: {
        args: ['YOUTUBE_RESPONSE_INVALID', { cause }],
        expectedParams: undefined,
        expectedCause: cause,
      },
      withDetails: {
        args: ['YOUTUBE_RESPONSE_INVALID', { params, cause }],
        expectedParams: params,
        expectedCause: cause,
      },
    } satisfies Record<
      string,
      {
        args: AppErrorArgs
        expectedParams: MessageParams | undefined
        expectedCause: Error | undefined
      }
    >),
  )('$name', ({ data: { args, expectedParams, expectedCause } }) => {
    const result = failure(...args)

    expect(result.error).toBeInstanceOf(AppError)
    expect(result.error.name).toBe('YOUTUBE_RESPONSE_INVALID')
    expect(result.error.message).toBe('Invalid YouTube API response.')
    if (expectedParams === undefined) {
      expect(result.error.params).toEqual({})
    } else {
      expect(result.error.params).toBe(expectedParams)
    }
    expect(result.error.cause).toBe(expectedCause)
    expect(Object.hasOwn(result.error, 'cause')).toBe(expectedCause !== undefined)
  })

  // JavaScript は Error 以外も投げられるため，null・undefined・任意のオブジェクトも変換しない．
  it.each(
    caseRows(cases.explicitFailureCause, {
      null: null,
      undefined: undefined,
      string: 'private thrown text',
      object: { reason: 'private detail' },
    }),
  )('$name', ({ data: cause }) => {
    const result = failure('UNEXPECTED_ERROR', { cause })

    expect(Object.hasOwn(result.error, 'cause')).toBe(true)
    expect(result.error.cause).toBe(cause)
    expect(result.error.message).toBe('An unexpected error occurred while processing the request.')
  })
})
