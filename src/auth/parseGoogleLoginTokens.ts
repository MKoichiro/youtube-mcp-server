import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

const tokenValueSchema = z.string().regex(/^\S+$/u)

const tokenResponseSchema = z.object({
  token_type: z.string().refine((value) => value.toLowerCase() === 'bearer'),
  access_token: tokenValueSchema,
  refresh_token: tokenValueSchema.nullish(),
  scope: z.string().min(1).optional(),
})

/** チャンネル照合に使うアクセストークンと，同じ応答で Google が発行した更新トークン． */
export interface GoogleLoginTokens {
  readonly accessToken: string
  /** 今回の応答に更新トークンがなければ `null`． */
  readonly refreshToken: string | null
}

/**
 * 認証コードの交換またはアクセストークンの再取得で得た応答を検証し，チャンネル照合に渡す値を取り出す．
 * 応答に scope があれば要求した権限と照合する．再取得時に省略された場合は resolveLoginRefreshToken が Google に照会する．
 *
 * @param value - 認証コード交換時は getToken の結果に含まれる tokens，再取得時は SDK の tokens イベントで複製した応答．
 * @param requestedScope - 同意リクエストに指定した YouTube 読み取りスコープ 1 件．
 * @returns 検証済みのトークン．形式が不正なら AUTH_TOKEN_RESPONSE_INVALID，権限が不足していれば AUTH_SCOPE_NOT_GRANTED を返す．
 */
export const parseGoogleLoginTokens = (
  value: unknown,
  requestedScope: string,
): Result<GoogleLoginTokens> => {
  const parsed = tokenResponseSchema.safeParse(value)
  if (!parsed.success) {
    return failure(EN.AUTH_TOKEN_RESPONSE_INVALID)
  }

  const { access_token, refresh_token, scope } = parsed.data
  if (scope !== undefined && !scope.split(' ').includes(requestedScope)) {
    return failure(EN.AUTH_SCOPE_NOT_GRANTED)
  }

  return success({ accessToken: access_token, refreshToken: refresh_token ?? null })
}
