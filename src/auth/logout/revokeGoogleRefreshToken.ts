import { gaxios } from 'google-auth-library'
import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

const REVOCATION_TIMEOUT_MS = 10_000
const invalidTokenSchema = z.object({ error: z.literal('invalid_token') })

/**
 * 保管庫の取り消し待ち更新トークン 1 件を Google に送信し，進捗を保存できるか判定する．
 *
 * @param refreshToken - この環境の解除中記録から取得した Google の更新トークン．
 * @param signal - 端末からの一括解除の中断を伝えるシグナル．
 * @returns 取り消し成功または対象トークンの失効を確認したら成功．未確認は 3231，中断は 3232．
 */
export const revokeGoogleRefreshToken = async (
  refreshToken: string,
  signal: AbortSignal,
): Promise<Result<void>> => {
  if (signal.aborted) {
    return failure(EN.AUTH_LOGOUT_ABORTED)
  }

  const deadline = AbortSignal.timeout(REVOCATION_TIMEOUT_MS)
  let response: gaxios.GaxiosResponse<unknown>
  try {
    response = await gaxios.request<unknown>({
      url: 'https://oauth2.googleapis.com/revoke',
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      data: new URLSearchParams({ token: refreshToken }),
      signal: AbortSignal.any([signal, deadline]),
      retry: false,
      redirect: 'error',
      responseType: 'json',
      validateStatus: () => true,
    })
  } catch {
    if (signal.aborted) {
      return failure(EN.AUTH_LOGOUT_ABORTED)
    }
    return failure(EN.AUTH_REVOCATION_UNCONFIRMED, {
      params: { reason: deadline.aborted ? 'timeout' : 'request-failed' },
    })
  }

  if (
    response.status === 200 ||
    (response.status === 400 && invalidTokenSchema.safeParse(response.data).success)
  ) {
    return success(undefined)
  }
  return failure(EN.AUTH_REVOCATION_UNCONFIRMED, { params: { reason: 'unexpected-response' } })
}
