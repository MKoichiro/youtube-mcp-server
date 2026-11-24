import { failure, type Result, success } from '#lib/result/index'

/** Google の同意画面から端末へ戻ったときに，認証コードを受け取れなかった理由． */
export type LoginCallbackError =
  'state-mismatch' | 'invalid-callback' | 'access-denied' | 'authorization-failed'

/**
 * Google の同意画面から端末に戻った応答が今回のログインに対応することを確認し，認証コードを取り出す．
 *
 * @param params - このログインのコールバック URL から取得したクエリーパラメーター．
 * @param expectedState - ログイン開始時に生成し，同意リクエストに含めたランダムな state．
 * @returns 成功時はトークン交換に渡す認証コード．失敗時は入力値を含まない理由だけを返す．
 */
export const parseLoginCallback = (
  params: URLSearchParams,
  expectedState: string,
): Result<string, LoginCallbackError> => {
  const states = params.getAll('state')
  if (expectedState === '' || states.length !== 1 || states[0] !== expectedState) {
    return failure('state-mismatch')
  }

  const codes = params.getAll('code')
  const errors = params.getAll('error')
  const [code] = codes
  if (codes.length === 1 && code?.trim() && errors.length === 0) {
    return success(code)
  }

  const [error] = errors
  if (errors.length === 1 && error?.trim() && codes.length === 0) {
    return failure(error === 'access_denied' ? 'access-denied' : 'authorization-failed')
  }
  return failure('invalid-callback')
}
