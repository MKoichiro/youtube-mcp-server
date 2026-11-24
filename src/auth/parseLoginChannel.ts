import { z } from 'zod'

import { failure, type Result, success } from '#lib/result/index'

const channelListSchema = z.object({
  items: z.array(z.unknown()),
  nextPageToken: z.string().nullish(),
  prevPageToken: z.string().nullish(),
  pageInfo: z.object({ totalResults: z.int().nonnegative().nullish() }).optional(),
})

const singleChannelSchema = z.tuple([
  z.object({
    id: z.string().regex(/^\S+$/u),
    snippet: z
      .object({ title: z.string().refine((title) => title.trim().length > 0) })
      .nullable()
      .catch(null),
  }),
])

/** 今回の認可で一意に照合できた YouTube チャンネル． */
export interface LoginChannel {
  readonly channelId: string
  /** 表示名を取得できなかった場合は `null`． */
  readonly displayName: string | null
}

export type LoginChannelError = 'invalid-channel-response' | 'login-channel-unconfirmed'

/**
 * channels.list の最初の応答から，今回の認可に対応するチャンネルを一つに特定する．
 *
 * @param value - mine を true にし，ページトークンを指定せずに取得した JSON 本体．
 * 部分応答を使う場合も，前後のページトークンとチャンネル ID を取得対象に含める．
 * @returns チャンネル ID と表示名．応答の形式が壊れている場合と，ID を一つに特定できない場合は理由を返す．
 */
export const parseLoginChannel = (value: unknown): Result<LoginChannel, LoginChannelError> => {
  const page = channelListSchema.safeParse(value)
  if (!page.success) {
    return failure('invalid-channel-response')
  }

  const { items, nextPageToken, prevPageToken, pageInfo } = page.data
  const totalResults = pageInfo?.totalResults ?? items.length
  const channel = singleChannelSchema.safeParse(items)
  if (!channel.success || totalResults !== 1 || nextPageToken || prevPageToken) {
    return failure('login-channel-unconfirmed')
  }

  const [{ id, snippet }] = channel.data
  return success({ channelId: id, displayName: snippet?.title ?? null })
}
