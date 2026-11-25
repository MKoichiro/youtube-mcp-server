import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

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

/**
 * channels.list の最初の応答から，今回の認可に対応するチャンネルを一つに特定する．
 *
 * @param value - mine を true にし，ページトークンを指定せずに取得した JSON 本体．
 * 部分応答を使う場合も，前後のページトークンとチャンネル ID を取得対象に含める．
 * @returns チャンネル ID と表示名．一覧の形式が不正なら YOUTUBE_RESPONSE_INVALID，
 * ID を一つに特定できなければ AUTH_CHANNEL_UNCONFIRMED を持つ失敗結果．
 */
export const parseLoginChannel = (value: unknown): Result<LoginChannel> => {
  const page = channelListSchema.safeParse(value)
  if (!page.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID)
  }

  const { items, nextPageToken, prevPageToken, pageInfo } = page.data
  const totalResults = pageInfo?.totalResults ?? items.length
  const channel = singleChannelSchema.safeParse(items)
  if (!channel.success || totalResults !== 1 || nextPageToken || prevPageToken) {
    return failure(EN.AUTH_CHANNEL_UNCONFIRMED)
  }

  const [{ id, snippet }] = channel.data
  return success({ channelId: id, displayName: snippet?.title ?? null })
}
