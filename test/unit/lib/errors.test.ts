import { describe, expect, it } from 'vitest'
import { AppError, type ErrorName } from '../../../src/lib/result/appError.ts'

describe('AppError', () => {
  // 元例外の参照と診断情報を維持し，公開メッセージには機密情報を流さない．
  it('retains a native cause without exposing it in the public message', () => {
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
  it.each(['private thrown text', 42, false, null, undefined])(
    'preserves a non-Error cause without formatting it: %j',
    (cause) => {
      const error = new AppError('UNEXPECTED_ERROR', { cause })

      expect(Object.hasOwn(error, 'cause')).toBe(true)
      expect(error.cause).toBe(cause)
      expect(error.message).toBe('An unexpected error occurred while processing the request.')
      expect(error.code).toBe(9001)
    },
  )

  // 本文に使わない引数もログへ渡せるよう，同じ params オブジェクトを保持する．
  it('formats named parameters and keeps other parameters available for logging', () => {
    const params = { httpStatus: 403, retryAfterMs: 500 }
    const error = new AppError('YOUTUBE_HTTP_ERROR', { params })

    expect(error.params).toBe(params)
    expect(error.code).toBe(3003)
    expect(error.level).toBe('warn')
    expect(error.message).toBe('YouTube API returned HTTP 403.')
  })

  // 作成位置の特定に使う先頭フレームを，AppError の内部実装で隠さない．
  it('captures the construction site without including the AppError constructor', () => {
    const detectFailure = (): AppError => new AppError('YOUTUBE_RESPONSE_INVALID')
    const error = detectFailure()

    expect(error.stack?.split('\n')[1]).toContain('detectFailure')
    expect(error.stack).not.toContain('at new AppError')
  })

  // タイムアウトの公開文には設定時間だけを使い，中断原因の URL は含めない．
  it('reports the timeout while keeping its original abort cause separate', () => {
    const cause = new DOMException('private request URL', 'TimeoutError')
    const error = new AppError('YOUTUBE_TIMEOUT', { params: { timeoutMs: 10_000 }, cause })

    expect(error.cause).toBe(cause)
    expect(error.message).toBe('YouTube API request timed out after 10000 ms.')
    expect(error.code).toBe(3001)
  })

  // 未指定時には cause キーを作らず，空の params をインスタンス間で共有しない．
  it('creates independent default parameters without an own cause', () => {
    const first = new AppError('INPUT_INVALID_VIDEO')
    const second = new AppError('INPUT_INVALID_VIDEO')

    expect(first.params).toEqual({})
    expect(first.params).not.toBe(second.params)
    expect(Object.hasOwn(first, 'cause')).toBe(false)
    expect(first.cause).toBeUndefined()
  })

  // params は参照を保持するが，公開文は作成時に確定し，後からの値変更で変わらない．
  it('keeps the message fixed when the retained parameters change', () => {
    const params = { httpStatus: 403 }
    const error = new AppError('YOUTUBE_HTTP_ERROR', { params })
    params.httpStatus = 503

    expect(error.params).toBe(params)
    expect(error.params.httpStatus).toBe(503)
    expect(error.message).toBe('YouTube API returned HTTP 403.')
  })

  // 未指定の補間値を推測せず，名前付き変数を残す formatMessage の契約を保つ．
  it('preserves missing placeholders without inventing parameter values', () => {
    const error = new AppError('YOUTUBE_HTTP_ERROR', { params: { retryAfterMs: 500 } })

    expect(error.message).toBe('YouTube API returned HTTP {httpStatus}.')
    expect(error.params).toEqual({ retryAfterMs: 500 })
  })

  // 検証の詳細は構造化したまま保持し，公開用の固定メッセージへ埋め込まない．
  it('retains structured validation details separately from the fixed public message', () => {
    const params = {
      details: [{ path: '$.items.0.snippet.title', message: 'Expected a string or null' }],
    }
    const error = new AppError('YOUTUBE_RESPONSE_INVALID', { params })

    expect(error.message).toBe('Invalid YouTube API response.')
    expect(error.params).toBe(params)
    expect(error.params.details).toBe(params.details)
  })

  // 引数の文字列化が失敗した場合は，別の AppError を作らず元の例外を伝える．
  it('propagates a parameter formatting error unchanged', () => {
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
  it.each([
    { name: 'CONFIG_MISSING_API_KEY', code: 1001, level: 'error' },
    { name: 'INPUT_INVALID_VIDEO', code: 2001, level: 'info' },
    { name: 'INPUT_UNSUPPORTED_PROTOCOL', code: 2002, level: 'info' },
    { name: 'INPUT_UNSUPPORTED_HOST', code: 2003, level: 'info' },
    { name: 'INPUT_UNSUPPORTED_URL', code: 2004, level: 'info' },
    { name: 'INPUT_INVALID_VIDEO_ID', code: 2005, level: 'info' },
    { name: 'YOUTUBE_TIMEOUT', code: 3001, level: 'warn' },
    { name: 'YOUTUBE_NETWORK_ERROR', code: 3002, level: 'warn' },
    { name: 'YOUTUBE_HTTP_ERROR', code: 3003, level: 'warn' },
    { name: 'YOUTUBE_BODY_ERROR', code: 3004, level: 'warn' },
    { name: 'VIDEO_UNAVAILABLE', code: 3005, level: 'info' },
    { name: 'YOUTUBE_RESPONSE_INVALID', code: 3006, level: 'error' },
    { name: 'UNEXPECTED_ERROR', code: 9001, level: 'error' },
    { name: 'MCP_RUNTIME_ERROR', code: 9002, level: 'error' },
  ] satisfies { name: ErrorName; code: number; level: 'info' | 'warn' | 'error' }[])(
    'exposes code $code and level $level for $name',
    ({ name, code, level }) => {
      const error = new AppError(name)

      expect(error.name).toBe(name)
      expect(error.code).toBe(code)
      expect(error.level).toBe(level)
    },
  )
})
