import { failure, type Result, success } from '#lib/result/index'

import { type AuthStoreState, authStoreStateSchema } from './authStoreState.ts'

/**
 * YouTube MCP サーバーの Google 連携状態を，暗号化保管庫への保存前と，同じ保管庫からの読み出し後に検証する．
 * クライアント設定や更新トークンがエラーに含まれないように，検証に失敗した場合は `invalid-state` を返す．
 */
const validateAuthStoreState = (value: unknown): Result<AuthStoreState, 'invalid-state'> => {
  const result = authStoreStateSchema.safeParse(value)
  return result.success ? success(result.data) : failure('invalid-state')
}

/**
 * YouTube MCP サーバーの Google 連携状態を検証し，利用者の OS アカウントにひも付いた Google 連携情報の暗号化保管庫へ渡す JSON 文字列に変換する．
 *
 * @param state - Google の OAuth クライアント設定と，通常時のチャンネル別の認可・使用中のチャンネル ID，または一括解除中の取り消し待ちトークンを持つ連携状態．
 * @returns 成功時は OAuth クライアントシークレットや登録状況に応じた Google の OAuth 更新トークンを含む平文 JSON．連携状態が不正なら `invalid-state`．
 */
export const encodeAuthStoreState = (state: AuthStoreState): Result<string, 'invalid-state'> => {
  const result = validateAuthStoreState(state)
  return result.ok ? success(JSON.stringify(result.data)) : result
}

/**
 * Google 連携情報の暗号化保管庫から読み出した平文 JSON を検証し，YouTube MCP サーバーの Google 連携状態を復元する．
 *
 * @param text - Google の OAuth クライアント設定とチャンネルの連携状態が記録された JSON 文字列．
 * @returns 成功時は検証済みの連携状態．JSON の構文が不正なら `invalid-json`，連携状態の形式が不正なら `invalid-state`．
 */
export const decodeAuthStoreState = (
  text: string,
): Result<AuthStoreState, 'invalid-json' | 'invalid-state'> => {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (cause) {
    if (cause instanceof SyntaxError) {
      return failure('invalid-json')
    }
    throw cause
  }
  return validateAuthStoreState(value)
}
