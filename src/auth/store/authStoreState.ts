import { z } from 'zod'

import { oauthClientConfigSchema } from '#src/auth/clientConfig/desktopClientConfig'

/** YouTube チャンネル ID と，Google が YouTube の読み取り認可で発行する OAuth 更新トークンに，空白を許さない． */
const idOrTokenSchema = z.string().regex(/^\S+$/u)

const channelRegistrationSchema = z.strictObject({
  channelId: idOrTokenSchema,
  displayName: z
    .string()
    .refine((value) => value.trim().length > 0)
    .nullable(),
  /** このチャンネルの YouTube データを読み取るアクセストークンを Google から再取得するための OAuth 更新トークン． */
  refreshToken: idOrTokenSchema,
})

const baseStateSchema = z.strictObject({
  version: z.literal(1),
  clientConfig: oauthClientConfigSchema,
})

/**
 * 通常時は，登録済みの YouTube チャンネルのうち，再生リストの読み取りに使う 1 チャンネルを選ぶ．
 * `activeChannelId` にはそのチャンネルの ID を保持する．登録が 0 件なら `null` とする．
 */
const readyStateSchema = baseStateSchema
  .extend({
    status: z.literal('ready'),
    channels: z.array(channelRegistrationSchema),
    activeChannelId: idOrTokenSchema.nullable(),
  })
  .refine(
    ({ channels }) => new Set(channels.map(({ channelId }) => channelId)).size === channels.length,
    { path: ['channels'], message: 'Duplicate channel ID' },
  )
  .refine(
    ({ activeChannelId, channels }) =>
      activeChannelId === null
        ? channels.length === 0
        : channels.some(({ channelId }) => channelId === activeChannelId),
    {
      path: ['activeChannelId'],
      message: 'Expected a registered channel or an empty registration list',
    },
  )

/**
 * この環境に登録したすべての YouTube チャンネルの利用を停止し，Google 側で読み取り認可の取り消しを進めている状態．
 * `activeChannelId` は `null` で，どの登録チャンネルの認可も再生リストの取得には使えない．
 * `pendingRefreshTokens` には，取り消しの完了をまだ確認できていない Google の OAuth 更新トークンを保持する．
 * 処理が中断した場合は，残ったトークンで取り消しを再試行する．
 */
const revokingStateSchema = baseStateSchema.extend({
  status: z.literal('revoking'),
  activeChannelId: z.null(),
  pendingRefreshTokens: z.array(idOrTokenSchema).min(1),
})

/**
 * YouTube MCP サーバーが，利用者の OS アカウントにひも付いた暗号化保管庫で読み書きする Google 連携状態．
 * Google の OAuth クライアント設定とともに，通常時はチャンネル別の認可と使用中のチャンネル ID を，
 * 一括解除中は取り消し待ちの Google の OAuth 更新トークンを保持する．
 */
export const authStoreStateSchema = z.discriminatedUnion('status', [
  readyStateSchema,
  revokingStateSchema,
])

export type AuthStoreState = z.output<typeof authStoreStateSchema>
