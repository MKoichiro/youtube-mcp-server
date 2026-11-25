import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { type AuthStoreState, authStoreStateSchema } from './authStoreState.ts'

/**
 * YouTube MCP サーバーの Google 連携状態を，暗号化保管庫への保存前と，同じ保管庫からの読み出し後に検証する．
 * クライアント設定や更新トークンがエラーに含まれないように，形式不正を示す AUTH_STORE_RECORD_INVALID に固定の理由だけを記録する．
 */
const validateAuthStoreState = (value: unknown): Result<AuthStoreState> => {
  const result = authStoreStateSchema.safeParse(value)
  return result.success
    ? success(result.data)
    : failure(EN.AUTH_STORE_RECORD_INVALID, { params: { reason: 'invalid-state' } })
}

/**
 * YouTube MCP サーバーの Google 連携状態を検証し，利用者の OS アカウントにひも付いた Google 連携情報の暗号化保管庫へ渡す JSON 文字列に変換する．
 *
 * @param state - Google の OAuth クライアント設定と，通常時のチャンネル別の認可・使用中のチャンネル ID，または一括解除中の取り消し待ちトークンを持つ連携状態．
 * @returns 成功時は OAuth クライアントシークレットや登録状況に応じた Google の OAuth 更新トークンを含む平文 JSON．連携状態が不正なら AUTH_STORE_RECORD_INVALID の理由を `invalid-state` とする．
 */
export const encodeAuthStoreState = (state: AuthStoreState): Result<string> => {
  const result = validateAuthStoreState(state)
  return result.ok ? success(JSON.stringify(result.data)) : result
}

/**
 * Google 連携情報の暗号化保管庫から読み出した平文 JSON を検証し，YouTube MCP サーバーの Google 連携状態を復元する．
 *
 * @param text - Google の OAuth クライアント設定とチャンネルの連携状態が記録された JSON 文字列．
 * @returns 成功時は検証済みの連携状態．失敗は AUTH_STORE_RECORD_INVALID．JSON の構文不正は `invalid-json`，状態の形式不正は `invalid-state` とする．
 */
export const decodeAuthStoreState = (text: string): Result<AuthStoreState> => {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (cause) {
    if (cause instanceof SyntaxError) {
      return failure(EN.AUTH_STORE_RECORD_INVALID, { params: { reason: 'invalid-json' } })
    }
    throw cause
  }
  return validateAuthStoreState(value)
}
