import { describe, expect, it } from 'vitest'

import { AppError, type AppErrorArgs } from '#src/errors/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { appErrorSuite } from '#test/cases/unit/errors/appError'

const cases = appErrorSuite.cases

describe('AppError', () => {
  // 元例外の参照と診断情報を維持し，公開メッセージには機密情報を流さない．
  it(caseTitle(cases.nativeCause), () => {
    const cause = new Error('private response body and API key')
    const causeStack = cause.stack
    const error = new AppError('YOUTUBE_BODY_ERROR', { cause })

    expect(error).toBeInstanceOf(Error)
    expect(error).toBeInstanceOf(AppError)
    expect(error.cause).toBe(cause)
    expect(cause.message).toBe('private response body and API key')
    expect(cause.stack).toBe(causeStack)
    expect(error.message).toBe('Failed to read the YouTube API response body or parse it as JSON.')
    expect(error.code).toBe(3004)
    expect(error.message).not.toContain(cause.message)
  })

  // Error 以外の throw 値も保持し，null と明示的な undefined を省略と区別する．
  it.each(
    caseRows(cases.nonErrorCause, {
      string: 'private thrown text',
      number: 42,
      boolean: false,
      null: null,
      undefined: undefined,
    }),
  )('$name', ({ data: cause }) => {
    const error = new AppError('UNEXPECTED_ERROR', { cause })

    expect(Object.hasOwn(error, 'cause')).toBe(true)
    expect(error.cause).toBe(cause)
    expect(error.message).toBe('An unexpected error occurred while processing the request.')
    expect(error.code).toBe(9001)
  })

  // 本文に使わない引数もログへ渡せるよう，同じ params オブジェクトを保持する．
  it(caseTitle(cases.formattedParameters), () => {
    const params = { httpStatus: 403, retryAfterMs: 500 }
    const error = new AppError('YOUTUBE_HTTP_ERROR', { params })

    expect(error.params).toBe(params)
    expect(error.code).toBe(3003)
    expect(error.level).toBe('warn')
    expect(error.message).toBe('YouTube API returned HTTP 403.')
  })

  // 作成位置の特定に使う先頭フレームを，AppError の内部実装で隠さない．
  it(caseTitle(cases.constructionSite), () => {
    const detectFailure = (): AppError => new AppError('YOUTUBE_RESPONSE_INVALID')
    const error = detectFailure()

    expect(error.stack?.split('\n')[1]).toContain('detectFailure')
    expect(error.stack).not.toContain('at new AppError')
  })

  // タイムアウトの公開文には設定時間だけを使い，中断原因の URL は含めない．
  it(caseTitle(cases.timeoutCause), () => {
    const cause = new DOMException('private request URL', 'TimeoutError')
    const error = new AppError('YOUTUBE_TIMEOUT', { params: { timeoutMs: 10_000 }, cause })

    expect(error.cause).toBe(cause)
    expect(error.message).toBe('YouTube API request timed out after 10000 ms.')
    expect(error.code).toBe(3001)
  })

  // 未指定時には cause キーを作らず，空の params をインスタンス間で共有しない．
  it(caseTitle(cases.independentDefaults), () => {
    const first = new AppError('INPUT_INVALID_VIDEO')
    const second = new AppError('INPUT_INVALID_VIDEO')

    expect(first.params).toEqual({})
    expect(first.params).not.toBe(second.params)
    expect(Object.hasOwn(first, 'cause')).toBe(false)
    expect(first.cause).toBeUndefined()
  })

  // params は参照を保持するが，公開文は作成時に確定し，後からの値変更で変わらない．
  it(caseTitle(cases.fixedMessage), () => {
    const params = { httpStatus: 403 }
    const error = new AppError('YOUTUBE_HTTP_ERROR', { params })
    params.httpStatus = 503

    expect(error.params).toBe(params)
    expect(error.params.httpStatus).toBe(503)
    expect(error.message).toBe('YouTube API returned HTTP 403.')
  })

  // 検証の詳細は構造化したまま保持し，公開用の固定メッセージへ埋め込まない．
  it(caseTitle(cases.structuredDetails), () => {
    const params = {
      details: [{ path: '$.items.0.snippet.title', message: 'Expected a string or null' }],
    }
    const error = new AppError('YOUTUBE_RESPONSE_INVALID', { params })

    expect(error.message).toBe('Invalid YouTube API response.')
    expect(error.params).toBe(params)
    expect(error.params.details).toBe(params.details)
  })

  // 診断情報は任意なので，省略時も同じ分類と公開文を返す．
  it(caseTitle(cases.optionalDetails), () => {
    const error = new AppError('YOUTUBE_RESPONSE_INVALID')

    expect(error.name).toBe('YOUTUBE_RESPONSE_INVALID')
    expect(error.message).toBe('Invalid YouTube API response.')
    expect(error.params).toEqual({})
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  // 設定エラーには対象項目名だけを渡し，公開文と診断情報へ設定値を持ち込まない．
  it.each(
    caseRows(cases.httpConfigurationFields, {
      port: 'HTTP_PORT',
      hosts: 'HTTP_ALLOWED_HOSTS',
      origins: 'HTTP_ALLOWED_ORIGINS',
    } as const),
  )('$name', ({ data: fieldName }) => {
    const error = new AppError('CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName } })

    expect(error.name).toBe('CONFIG_INVALID_HTTP_CONFIG')
    expect(error.code).toBe(1002)
    expect(error.level).toBe('error')
    expect(error.message).toBe('Invalid HTTP server configuration.')
    expect(error.params).toEqual({ fieldName })
    expect(Object.hasOwn(error, 'cause')).toBe(false)
    expect(error.cause).toBeUndefined()
  })

  // HTTP サーバーの元例外は診断用に保持し，公開文と params へは転記しない．
  it(caseTitle(cases.httpServerCause), () => {
    const cause = new Error('private HTTP listener address')
    const causeStack = cause.stack
    const error = new AppError('HTTP_SERVER_ERROR', { cause })

    expect(error.name).toBe('HTTP_SERVER_ERROR')
    expect(error.code).toBe(9003)
    expect(error.level).toBe('error')
    expect(error.message).toBe('An HTTP server error occurred.')
    expect(error.params).toEqual({})
    expect(error.cause).toBe(cause)
    expect(cause.message).toBe('private HTTP listener address')
    expect(cause.stack).toBe(causeStack)
    expect(error.message).not.toContain(cause.message)
  })

  // 現在の各分類について，公開番号と推奨レベルの対応を実装のカタログから独立して確認する．
  // 設定・入力・API/解析・予期しない障害は，番号帯と記録レベルが異なる．
  it.each(
    caseRows(cases.classification, {
      missingApiKey: { args: ['CONFIG_MISSING_API_KEY'], code: 1001, level: 'error' },
      invalidHttpConfig: {
        args: ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: 'HTTP_PORT' } }],
        code: 1002,
        level: 'error',
      },
      invalidVideo: { args: ['INPUT_INVALID_VIDEO'], code: 2001, level: 'info' },
      unsupportedProtocol: { args: ['INPUT_UNSUPPORTED_PROTOCOL'], code: 2002, level: 'info' },
      unsupportedHost: { args: ['INPUT_UNSUPPORTED_HOST'], code: 2003, level: 'info' },
      unsupportedUrl: { args: ['INPUT_UNSUPPORTED_URL'], code: 2004, level: 'info' },
      invalidVideoId: { args: ['INPUT_INVALID_VIDEO_ID'], code: 2005, level: 'info' },
      timeout: {
        args: ['YOUTUBE_TIMEOUT', { params: { timeoutMs: 10_000 } }],
        code: 3001,
        level: 'warn',
      },
      networkError: { args: ['YOUTUBE_NETWORK_ERROR'], code: 3002, level: 'warn' },
      httpError: {
        args: ['YOUTUBE_HTTP_ERROR', { params: { httpStatus: 403 } }],
        code: 3003,
        level: 'warn',
      },
      bodyError: { args: ['YOUTUBE_BODY_ERROR'], code: 3004, level: 'warn' },
      unavailable: { args: ['VIDEO_UNAVAILABLE'], code: 3005, level: 'info' },
      invalidResponse: { args: ['YOUTUBE_RESPONSE_INVALID'], code: 3006, level: 'error' },
      unexpectedError: { args: ['UNEXPECTED_ERROR'], code: 9001, level: 'error' },
      mcpRuntimeError: { args: ['MCP_RUNTIME_ERROR'], code: 9002, level: 'error' },
      httpServerError: { args: ['HTTP_SERVER_ERROR'], code: 9003, level: 'error' },
    } satisfies Record<
      string,
      { args: AppErrorArgs; code: number; level: 'info' | 'warn' | 'error' }
    >),
  )('$name', ({ data: { args, code, level } }) => {
    const error = new AppError(...args)

    expect(error.name).toBe(args[0])
    expect(error.code).toBe(code)
    expect(error.level).toBe(level)
  })
})
