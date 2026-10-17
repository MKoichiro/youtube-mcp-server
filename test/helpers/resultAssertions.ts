import { expect } from 'vitest'
import type { Result } from '../../src/lib/result/types.ts'

/**
 * 失敗結果が空でない説明と安全な整数のエラーコードを持つことを検証する．
 *
 * @remarks
 * 説明の内容や秘匿性，コードとエラー分類の対応は検証しない．
 * @param result - 成否とエラーの基本形を検証する処理結果．
 * @throws 成功結果の場合，または説明・コードが条件を満たさない場合にアサーションが失敗する．
 */
export const expectFailureResult = (result: Result<unknown>): void => {
  expect(result.ok).toBe(false)

  if (!result.ok) {
    expect(result.error.message).toMatch(/\S/)
    expect(Number.isSafeInteger(result.error.code)).toBe(true)
  }
}
