import { describe, expect, it } from 'vitest'
import { AppError, type ErrorName } from '../../../src/result/index.ts'
import { unitCases } from '../../cases/unit.ts'
import { caseRows, caseTitle } from '../../cases/helpers.ts'

const cases = unitCases.errors.cases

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

  // 未指定の補間値を推測せず，名前付き変数を残す formatMessage の契約を保つ．
  it(caseTitle(cases.missingPlaceholder), () => {
    const error = new AppError('YOUTUBE_HTTP_ERROR', { params: { retryAfterMs: 500 } })

    expect(error.message).toBe('YouTube API returned HTTP {httpStatus}.')
    expect(error.params).toEqual({ retryAfterMs: 500 })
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

  // 引数の文字列化が失敗した場合は，別の AppError を作らず元の例外を伝える．
  it(caseTitle(cases.formattingFailure), () => {
    const cause = new Error('Cannot format the parameter.')
    const httpStatus = {
      toString: () => {
        throw cause
      },
    }

    let caught: unknown
    try {
      new AppError('YOUTUBE_HTTP_ERROR', { params: { httpStatus } })
    } catch (error) {
      caught = error
    }

    expect(caught).toBe(cause)
  })

  // 現在の各分類について，公開番号と推奨レベルの対応を実装のカタログから独立して確認する．
  // 設定・入力・API/解析・予期しない障害は，番号帯と記録レベルが異なる．
  it.each(
    caseRows(cases.classification, {
      missingApiKey: { name: 'CONFIG_MISSING_API_KEY', code: 1001, level: 'error' },
      invalidVideo: { name: 'INPUT_INVALID_VIDEO', code: 2001, level: 'info' },
      unsupportedProtocol: { name: 'INPUT_UNSUPPORTED_PROTOCOL', code: 2002, level: 'info' },
      unsupportedHost: { name: 'INPUT_UNSUPPORTED_HOST', code: 2003, level: 'info' },
      unsupportedUrl: { name: 'INPUT_UNSUPPORTED_URL', code: 2004, level: 'info' },
      invalidVideoId: { name: 'INPUT_INVALID_VIDEO_ID', code: 2005, level: 'info' },
      timeout: { name: 'YOUTUBE_TIMEOUT', code: 3001, level: 'warn' },
      networkError: { name: 'YOUTUBE_NETWORK_ERROR', code: 3002, level: 'warn' },
      httpError: { name: 'YOUTUBE_HTTP_ERROR', code: 3003, level: 'warn' },
      bodyError: { name: 'YOUTUBE_BODY_ERROR', code: 3004, level: 'warn' },
      unavailable: { name: 'VIDEO_UNAVAILABLE', code: 3005, level: 'info' },
      invalidResponse: { name: 'YOUTUBE_RESPONSE_INVALID', code: 3006, level: 'error' },
      unexpectedError: { name: 'UNEXPECTED_ERROR', code: 9001, level: 'error' },
      mcpRuntimeError: { name: 'MCP_RUNTIME_ERROR', code: 9002, level: 'error' },
    } satisfies Record<
      string,
      { name: ErrorName; code: number; level: 'info' | 'warn' | 'error' }
    >),
  )('$name', ({ data: { name, code, level } }) => {
    const error = new AppError(name)

    expect(error.name).toBe(name)
    expect(error.code).toBe(code)
    expect(error.level).toBe(level)
  })
})
