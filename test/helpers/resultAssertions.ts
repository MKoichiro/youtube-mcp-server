import { expect } from 'vitest'

/** 共通検証に必要な成否と失敗メッセージを持つ結果． */
export type ResultWithFailureMessage = { ok: true } | { ok: false; message: string }

/** 失敗結果であり，空白だけではないメッセージを持つことを確認する． */
export const expectFailureResult = (result: ResultWithFailureMessage): void => {
  expect(result.ok).toBe(false)

  if (!result.ok) {
    expect(result.message).toMatch(/\S/)
  }
}
