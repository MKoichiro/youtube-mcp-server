import { describe, expect, expectTypeOf, it } from 'vitest'
import { createAppErrorClass } from '../../../lib/result/createAppErrorClass.ts'
import { createAppErrorClassSuite } from '../../cases/unit/lib/createAppErrorClass.ts'
import { caseTitle } from '../../cases/helpers.ts'

const cases = createAppErrorClassSuite.cases

// YouTube の分類や Pino のレベルを使わず，定義だけで別用途のクラスを生成できることを確認する．
const StorageError = createAppErrorClass({
  REQUEST_FAILED: { code: 41, level: 'critical', message: 'Cannot read {resource}.' },
  NOT_FOUND: { code: 42, level: 'notice', message: 'Resource not found.' },
} as const)

const DeliveryError = createAppErrorClass({
  REQUEST_FAILED: { code: 71, level: 'retry', message: 'Cannot deliver {resource}.' },
} as const)

describe('createAppErrorClass', () => {
  // 同じ失敗名でも，設定とクラスの識別が別のアプリへ混ざらないことを確認する．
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

  // 推論結果を型チェックし，任意の string へ広がって未定義の失敗名を許さないことを確認する．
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

  // 基盤は項目の必須性を決めず，未指定の名前付き変数を残す．
  it(caseTitle(cases.missingPlaceholder), () => {
    const params = { retryAfterMs: 500 }
    const error = new StorageError('REQUEST_FAILED', { params })

    expect(error.message).toBe('Cannot read {resource}.')
    expect(error.params).toBe(params)
  })

  // アプリ固有の項目型とは独立して，文字列化で発生した例外をそのまま伝える．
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
