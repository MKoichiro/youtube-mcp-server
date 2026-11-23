import { z } from 'zod'

/** Google のデスクトップアプリ用 OAuth クライアント ID とクライアントシークレットに，空文字列や前後の空白を許さない． */
const credentialValueSchema = z
  .string()
  .min(1)
  .refine((value) => value === value.trim())

/**
 * YouTube MCP サーバーが Google 連携情報を保存する，利用者の OS アカウントにひも付いた暗号化保管庫で使う形式．
 * Google の OAuth クライアント設定をこの保管庫へ保存するときと，読み戻すときに，クライアント ID とクライアントシークレットを検証する．
 */
export const oauthClientConfigSchema = z.object({
  clientId: credentialValueSchema,
  clientSecret: credentialValueSchema,
})

/** Google の OAuth クライアントを作成するための検証済み設定． */
export type OAuthClientConfig = z.output<typeof oauthClientConfigSchema>

/**
 * Google のデスクトップアプリ用設定 JSON から OAuth クライアント ID とクライアントシークレットを取り出し，
 * Google 連携情報の暗号化保管庫に保存する形式へ変換する．
 */
export const desktopClientFileSchema = z
  .object({
    installed: z.object({
      client_id: credentialValueSchema,
      client_secret: credentialValueSchema,
    }),
  })
  .transform(({ installed }): OAuthClientConfig => ({
    clientId: installed.client_id,
    clientSecret: installed.client_secret,
  }))
