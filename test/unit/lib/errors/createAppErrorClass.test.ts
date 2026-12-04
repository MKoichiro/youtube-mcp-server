import { describe, expect, expectTypeOf, it } from 'vitest'

import { createAppErrorClass } from '#lib/errors/createAppErrorClass'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createAppErrorClassSuite } from '#test/cases/unit/lib/errors/createAppErrorClass'

const cases = createAppErrorClassSuite.cases

// Build an unrelated error class from a definition independent of YouTube categories and Pino levels.
const StorageError = createAppErrorClass({
  REQUEST_FAILED: { code: 41, level: 'critical', message: 'Cannot read {resource}.' },
  NOT_FOUND: { code: 42, level: 'notice', message: 'Resource not found.' },
} as const)

const DeliveryError = createAppErrorClass({
  REQUEST_FAILED: { code: 71, level: 'retry', message: 'Cannot deliver {resource}.' },
} as const)

describe('createAppErrorClass', () => {
  // Keep configurations and class identities separate across apps that share a failure name.
  it(caseTitle(cases.independentDefinitions), () => {
    const storage = new StorageError('REQUEST_FAILED', { params: { resource: 'archive' } })
    const delivery = new DeliveryError('REQUEST_FAILED', { params: { resource: 'parcel' } })

    expect(storage).toBeInstanceOf(Error)
    expect(storage).toBeInstanceOf(StorageError)
    expect(storage).not.toBeInstanceOf(DeliveryError)
    expect(storage).toMatchObject({
      name: 'REQUEST_FAILED',
      code: 41,
      level: 'critical',
      message: 'Cannot read archive.',
    })
    expect(delivery).toBeInstanceOf(DeliveryError)
    expect(delivery).not.toBeInstanceOf(StorageError)
    expect(delivery).toMatchObject({
      name: 'REQUEST_FAILED',
      code: 71,
      level: 'retry',
      message: 'Cannot deliver parcel.',
    })
  })

  // Check inferred types stay narrow enough to reject undefined failure names.
  it(caseTitle(cases.inferredTypes), () => {
    expectTypeOf<ConstructorParameters<typeof StorageError>[0]>().toEqualTypeOf<
      'REQUEST_FAILED' | 'NOT_FOUND'
    >()
    expectTypeOf<InstanceType<typeof StorageError>['level']>().toEqualTypeOf<
      'critical' | 'notice'
    >()
    expectTypeOf<ConstructorParameters<typeof DeliveryError>[0]>().toEqualTypeOf<'REQUEST_FAILED'>()
    expectTypeOf<InstanceType<typeof DeliveryError>['level']>().toEqualTypeOf<'retry'>()
  })

  it.each(
    caseRows(cases.messageSelection, {
      selected: { locked: true, message: 'Unlock archive first.' },
      fallback: { locked: false, message: 'Cannot read archive.' },
    }),
  )('$name', ({ data: { locked, message } }) => {
    const ReadError = createAppErrorClass({
      READ_FAILED: {
        code: 41,
        level: 'critical',
        message: 'Cannot read {resource}.',
        selectMessage: (params) =>
          params.locked === true ? 'Unlock {resource} first.' : undefined,
      },
    })
    const params = { resource: 'archive', locked }
    const error = new ReadError('READ_FAILED', { params })

    expect(error.message).toBe(message)
    expect(error.params).toBe(params)
  })

  // Let the application determine required fields and preserve unprovided named placeholders.
  it(caseTitle(cases.missingPlaceholder), () => {
    const params = { retryAfterMs: 500 }
    const error = new StorageError('REQUEST_FAILED', { params })

    expect(error.message).toBe('Cannot read {resource}.')
    expect(error.params).toBe(params)
  })

  // Propagate string conversion exceptions independently of the application's field types.
  it(caseTitle(cases.formattingFailure), () => {
    const cause = new Error('Cannot format the parameter.')
    const resource = {
      toString: () => {
        throw cause
      },
    }

    let caught: unknown
    try {
      new StorageError('REQUEST_FAILED', { params: { resource } })
    } catch (error) {
      caught = error
    }

    expect(caught).toBe(cause)
  })
})
