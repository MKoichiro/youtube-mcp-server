import { assert, expect } from 'vitest'

import { AppError, type ErrorName } from '#src/errors/index'
import type { Result } from '#src/result/index'

/**
 * 失敗結果が空でない説明と安全な整数のエラーコードを持つことを検証する．
 *
 * @remarks
 * 説明の内容や秘匿性，コードとエラー分類の対応は検証しない．
 * @param result - 成否とエラーの基本形を検証する処理結果．
 * @returns 検証済みの元の AppError．追加の検証に使えるよう，同じ参照を返す．
 * @throws 成功結果の場合，または説明・コードが条件を満たさない場合にアサーションが失敗する．
 */
export const expectFailureResult = (result: Result<unknown>): AppError => {
  assert(!result.ok, 'Expected a failure result')
  expect(result.error.message).toMatch(/\S/)
  expect(Number.isSafeInteger(result.error.code)).toBe(true)
  return result.error
}

/** 認証処理の失敗について，公開する分類・番号・診断項目と，元例外を含まないことを検証する． */
export const expectAuthFailure = (
  result: Result<unknown>,
  name: ErrorName,
  code: number,
  params: Readonly<Record<string, unknown>> = {},
): AppError => {
  const error = expectFailureResult(result)
  expect(error).toBeInstanceOf(AppError)
  expect(error.name).toBe(name)
  expect(error.code).toBe(code)
  expect(error.params).toStrictEqual(params)
  expect(error).not.toHaveProperty('cause')
  return error
}
