import type { youtube_v3 } from '@googleapis/youtube'
import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

import { videoInfoSchema } from '#src/youtube/videoInfoSchema'

import { getVideoInfo } from './getVideoInfo.ts'

/**
 * `get-video-info` が受け付ける，引数オブジェクトの形式．
 *
 * @remarks
 * `video` キーを必須の文字列として検証する．このスキーマでは空文字も許可する．
 * URL の対応範囲や動画 ID の形式は，実行時に `getVideoInfo` 内の `normalizeVideoId` が検証する．
 * API キーはサーバー設定から渡すため，MCP クライアント向けの入力には含めない．
 */
const videoInfoInputSchema = z.object({
  video: z
    .string()
    .describe(
      'An 11-character YouTube video ID or a supported watch, Shorts, live, embed, ' +
        'legacy /v/, or youtu.be URL. Mobile watch URLs, YouTube Music watch URLs, ' +
        'and youtube-nocookie.com embed URLs are also supported.',
    ),
})

/**
 * `get-video-info` の入出力スキーマと実行関数を，MCP サーバーへ登録する．
 *
 * @remarks
 * `server` ごとに一度呼ぶ．Tool の説明と `readOnlyHint` を公開し，
 * 実行要求を受けると入力の `video`，共有する `youtubeClient`，
 * SDK が要求ごとに提供する `ctx.mcpReq.signal` を {@link getVideoInfo} へ渡す．
 * 文字列以外の入力は SDK のスキーマ検証で拒否し，動画形式の検証と取得は `getVideoInfo` に委譲する．
 * Tool 実行の応答は `getVideoInfo` が生成し，成功時は構造化データとテキスト，失敗時はエラーテキストを返す．
 * 要求のキャンセルや接続切断では，SDK が signal を中止する．
 * 実行開始前に中止済みなら，`getVideoInfo` を呼び出さずに中止理由を送出する．
 * アプリは中止を伝播させ，キャンセル済み要求への応答を送信しない処理は SDK に委ねる．
 * 登録時には YouTube API を呼ばず，transport の接続やサーバーの起動・終了も行わない．
 * 実行中の `getVideoInfo` を追跡し，終了した処理は追跡対象から取り除く．
 * 返す待機関数は，接続を閉じてから呼ぶ．中止通知や終了期限の管理は行わない．
 *
 * @param server - Tool を登録する `McpServer` のインスタンス．
 * @param youtubeClient - 起動時に API キーを設定した，共有する YouTube クライアント．
 * 登録した Tool の実行関数に保持させ，要求ごとに同じインスタンスを渡す．
 * @returns 呼び出した時点で実行中の `getVideoInfo` が，成功・失敗にかかわらずすべて終了するまで待つ関数．
 * Tool の実行結果は，後の MCP 要求に対して `getVideoInfo` が返す．
 * @throws 同名の Tool が `server` に登録済みの場合，SDK が `Error` を投げる．
 */
export const registerGetVideoInfo = (
  server: McpServer,
  youtubeClient: youtube_v3.Youtube,
): (() => Promise<void>) => {
  const pendingCalls = new Set<ReturnType<typeof getVideoInfo>>()

  server.registerTool(
    'get-video-info',
    {
      title: 'Get YouTube video information',
      description:
        'Get metadata for a public YouTube video from an 11-character ID or a supported ' +
        'watch, Shorts, live, embed, legacy /v/, or youtu.be URL.',
      inputSchema: videoInfoInputSchema,
      outputSchema: videoInfoSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    async ({ video }, ctx) => {
      // 接続終了などで中止済みなら，新たな取得処理を始めない．
      ctx.mcpReq.signal.throwIfAborted()

      const pending = getVideoInfo(video, youtubeClient, ctx.mcpReq.signal)
      pendingCalls.add(pending)

      try {
        return await pending
      } finally {
        pendingCalls.delete(pending)
      }
    },
  )

  return async (): Promise<void> => {
    await Promise.allSettled(pendingCalls)
  }
}
