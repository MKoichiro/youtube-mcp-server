import { describe, expect, it } from 'vitest'
import { formatRecord } from '../../../src/logging/formatRecord.ts'
import { AppError } from '../../../src/result/index.ts'
import { formatRecordSuite } from '../../cases/unit/logging/formatRecord.ts'
import { caseRows, caseTitle } from '../../cases/helpers.ts'

const cases = formatRecordSuite.cases

describe('formatRecord', () => {
  // 通常ログと失敗ログの両方で，明示したテンプレートの変数を展開できることを確認する．
  it(caseTitle(cases.messageParameters), () => {
    const record = formatRecord('operation.completed', {
      message: 'Processed {count} items for {name}.',
      params: { count: 2, name: 'demo' },
    })
    expect(record.message).toBe('Processed 2 items for demo.')
    const errorRecord = formatRecord('operation.failed', {
      error: new AppError('UNEXPECTED_ERROR'),
      message: 'Request {requestId} failed.',
      params: { requestId: 42 },
    })
    expect(errorRecord.message).toBe('Request 42 failed.')
  })

  // 波括弧を含む値を使い，生成済みメッセージの二重展開を防ぎつつ変数の補完を確認する．
  it(caseTitle(cases.singleExpansion), () => {
    const params = { httpStatus: 403, retryAfterMs: '{replacement}' }
    const error = new AppError('YOUTUBE_HTTP_ERROR', { params })
    // ここではエラーの生成規則ではなく，整形処理へ渡した本文の再展開を検証する．
    error.message = 'Failed with {replacement}.'
    const record = formatRecord('response.failed', {
      error,
      params: { replacement: 'must-not-be-substituted' },
    })
    expect(record.message).toBe(error.message)
    expect(record.message).toContain('{replacement}')
    const overrideRecord = formatRecord('response.failed', {
      error,
      message: 'HTTP {httpStatus}; retry after {retryAfterMs} ms.',
    })
    expect(overrideRecord.message).toBe('HTTP 403; retry after {replacement} ms.')
  })

  // 変数の一部または空オブジェクトを明示し，エラーの変数とマージせず元の値も保持することを確認する．
  it(caseTitle(cases.parameterOverride), () => {
    const params = { httpStatus: 403, retryAfterMs: 500 }
    const error = new AppError('YOUTUBE_HTTP_ERROR', { params })
    const message = error.message
    const record = formatRecord('response.failed', {
      error,
      message: '{httpStatus}: {retryAfterMs}',
      params: { httpStatus: 'override' },
    })
    expect(record.fields).toHaveProperty('variables', { httpStatus: 'override' })
    expect(record.message).toBe('override: {retryAfterMs}')
    const emptyParamsRecord = formatRecord('response.failed', {
      error,
      message: '{httpStatus}',
      params: {},
    })
    expect(emptyParamsRecord.fields).toHaveProperty('variables', {})
    expect(emptyParamsRecord.message).toBe('{httpStatus}')
    // 参照の同一性に加え，同じオブジェクト内の値が書き換えられていないことも確認する．
    expect(error.params).toBe(params)
    expect(error.params).toEqual({ httpStatus: 403, retryAfterMs: 500 })
    expect(error.message).toBe(message)
  })

  // 個別の検証詳細は配列のまま返し，ログのメッセージには固定の公開文を使う．
  it(caseTitle(cases.validationDetails), () => {
    const params = {
      details: [
        { path: '$.items.0.snippet.title', message: 'Expected a string or null' },
        {
          path: '$.items.0.snippet.thumbnails.0.width',
          message: 'Expected a non-negative value',
        },
      ],
    }
    const error = new AppError('YOUTUBE_RESPONSE_INVALID', { params })

    const record = formatRecord('response.failed', { error })

    expect(record.fields).toHaveProperty('variables', params)
    expect(record.message).toBe('Invalid YouTube API response.')
    expect(error.params).toBe(params)
  })

  // 有限値・負数・非有限値を比較し，所要時間として不適切な値を返さないことを確認する．
  it.each(
    caseRows(cases.duration, {
      positive: { durationMs: 1.5, expected: 1.5 },
      zero: { durationMs: 0, expected: 0 },
      negative: { durationMs: -3, expected: 0 },
      nan: { durationMs: NaN, expected: undefined },
      positiveInfinity: { durationMs: Infinity, expected: undefined },
      negativeInfinity: { durationMs: -Infinity, expected: undefined },
    }),
  )('$name', ({ data: { durationMs, expected } }) => {
    const record = formatRecord('operation.completed', { durationMs })
    expect(record.fields).toHaveProperty('durationMs', expected)
  })
})
