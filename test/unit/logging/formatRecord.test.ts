import { describe, expect, it } from 'vitest'

import { AppError } from '#src/errors/index'
import { formatRecord } from '#src/logging/formatRecord'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { formatRecordSuite } from '#test/cases/unit/logging/formatRecord'

const cases = formatRecordSuite.cases

describe('formatRecord', () => {
  // Expand explicit template variables for ordinary and failure logs.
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

  // Use braces in a value to check variable fallback without expanding an already rendered message twice.
  it(caseTitle(cases.singleExpansion), () => {
    const params = { httpStatus: 403, retryAfterMs: '{replacement}' }
    const error = new AppError('YOUTUBE_HTTP_ERROR', { params })
    // Exercise repeated expansion of the text passed to formatting independently of error construction.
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

  // Pass partial or empty variables and verify they remain intact and are used without merging error variables.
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
    // Check reference identity and the values inside the referenced object.
    expect(error.params).toBe(params)
    expect(error.params).toEqual({ httpStatus: 403, retryAfterMs: 500 })
    expect(error.message).toBe(message)
  })

  // Retain validation details as an array and use the fixed public text for the log message.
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

  // Compare finite, negative and non-finite values to rule out invalid elapsed durations.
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
