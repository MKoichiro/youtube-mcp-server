import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

/**
 * Google の同意画面から端末に戻った応答が今回のログインに対応することを確認し，認証コードを取り出す．
 *
 * @param params - このログインのコールバック URL から取得したクエリーパラメーター．
 * @param expectedState - ログイン開始時に生成し，同意リクエストに含めたランダムな state．
 * @returns トークン交換に渡す認証コード，または照合・形式・同意の失敗を表す AppError．
 */
export const parseLoginCallback = (
  params: URLSearchParams,
  expectedState: string,
): Result<string> => {
  const states = params.getAll('state')
  if (expectedState === '' || states.length !== 1 || states[0] !== expectedState) {
    return failure(EN.AUTH_CALLBACK_INVALID, { params: { reason: 'state-mismatch' } })
  }

  const codes = params.getAll('code')
  const errors = params.getAll('error')
  const [code] = codes
  if (codes.length === 1 && code?.trim() && errors.length === 0) {
    return success(code)
  }

  const [error] = errors
  if (errors.length === 1 && error?.trim() && codes.length === 0) {
    return failure(error === 'access_denied' ? EN.AUTH_CONSENT_DENIED : EN.AUTH_CONSENT_FAILED)
  }
  return failure(EN.AUTH_CALLBACK_INVALID, { params: { reason: 'invalid-parameters' } })
}
