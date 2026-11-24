import { z } from 'zod'

import { failure, type Result, success } from '#lib/result/index'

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

export type GoogleLoginTokenError = 'invalid-token-response' | 'login-scope-not-granted'

/**
 * 認証コードの交換またはアクセストークンの再取得で得た応答を検証し，チャンネル照合に渡す値を取り出す．
 * 応答に scope があれば要求した権限と照合する．再取得時に省略された場合は resolveLoginRefreshToken が Google に照会する．
 *
 * @param value - 認証コード交換時は getToken の結果に含まれる tokens，再取得時は SDK の tokens イベントで複製した応答．
 * @param requestedScope - 同意リクエストに指定した YouTube 読み取りスコープ 1 件．
 * @returns 検証済みのトークン．形式が不正な場合と，応答の scope に要求した権限が含まれない場合は理由だけを返す．
 */
export const parseGoogleLoginTokens = (
  value: unknown,
  requestedScope: string,
): Result<GoogleLoginTokens, GoogleLoginTokenError> => {
  const parsed = tokenResponseSchema.safeParse(value)
  if (!parsed.success) {
    return failure('invalid-token-response')
  }

  const { access_token, refresh_token, scope } = parsed.data
  if (scope !== undefined && !scope.split(' ').includes(requestedScope)) {
    return failure('login-scope-not-granted')
  }

  return success({ accessToken: access_token, refreshToken: refresh_token ?? null })
}
