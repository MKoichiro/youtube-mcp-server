import type { youtube_v3 } from '@googleapis/youtube'
import type { McpServer } from '@modelcontextprotocol/server'

import { handleGetVideoInfo } from './handleGetVideoInfo.ts'
import {
  GET_VIDEO_INFO_DEFAULTS,
  getVideoInfoInputSchema,
  MAX_VIDEO_INPUTS,
  MIN_VIDEO_INPUTS,
} from './inputSchema.ts'
import { getVideoInfoOutputSchema } from './structuredContentSchema.ts'

/**
 * `get-video-info` の入出力スキーマと実行関数を，MCP サーバーへ登録する．
 *
 * @remarks
 * `server` ごとに一度呼ぶ．Tool の説明と `readOnlyHint` を公開し，
 * 実行要求を受けると検証済みの入力，共有する `youtubeClient`，
 * SDK が要求ごとに提供する `ctx.mcpReq.signal` を {@link handleGetVideoInfo} へ渡す．
 * 配列の形式や件数が不正な入力は SDK のスキーマ検証で拒否し，動画形式の検証と取得は `handleGetVideoInfo` に委譲する．
 * Tool 実行の応答は `handleGetVideoInfo` が生成し，成功時は構造化データとテキスト，失敗時はエラーテキストを返す．
 * 要求のキャンセルや接続切断では，SDK が signal を中止する．
 * 実行開始前に中止済みなら，`handleGetVideoInfo` を呼び出さずに中止理由を送出する．
 * アプリは中止を伝播させ，キャンセル済み要求への応答を送信しない処理は SDK に委ねる．
 * 登録時には YouTube API を呼ばず，transport の接続やサーバーの起動・終了も行わない．
 * 実行中の `handleGetVideoInfo` を追跡し，終了した処理は追跡対象から取り除く．
 * 返す待機関数は，接続を閉じてから呼ぶ．中止通知や終了期限の管理は行わない．
 *
 * @param server - Tool を登録する `McpServer` のインスタンス．
 * @param youtubeClient - 起動時に API キーを設定した，共有する YouTube クライアント．
 * 登録した Tool の実行関数に保持させ，要求ごとに同じインスタンスを渡す．
 * @returns 呼び出した時点で実行中の `handleGetVideoInfo` が，成功・失敗にかかわらずすべて終了するまで待つ関数．
 * Tool の実行結果は，後の MCP 要求に対して `handleGetVideoInfo` が返す．
 * @throws 同名の Tool が `server` に登録済みの場合，SDK が `Error` を投げる．
 */
export const registerGetVideoInfo = (
  server: McpServer,
  youtubeClient: youtube_v3.Youtube,
): (() => Promise<void>) => {
  const pendingCalls = new Set<ReturnType<typeof handleGetVideoInfo>>()

  server.registerTool(
    'get-video-info',
    {
      title: 'Get YouTube video information',
      description:
        'Get metadata for public YouTube videos from 11-character IDs or supported ' +
        'watch, Shorts, live, embed, legacy /v/, or youtu.be URLs. ' +
        `Accepts ${MIN_VIDEO_INPUTS} to ${MAX_VIDEO_INPUTS} inputs and returns one result per input in the same order. ` +
        'An input that failed has an error, and a video that YouTube did not return has a null result. ' +
        `Descriptions are limited to ${GET_VIDEO_INFO_DEFAULTS.DEFAULT_DESCRIPTION_MAX_CHARS} characters by default. ` +
        'description and descriptionTruncated are returned together, and descriptionTruncated ' +
        'is true only when the text was shortened. ' +
        'To read the rest, request that video again with descriptionMaxChars set to -1.',
      inputSchema: getVideoInfoInputSchema,
      outputSchema: getVideoInfoOutputSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    async (input, ctx) => {
      // 接続終了などで中止済みなら，新たな取得処理を始めない．
      ctx.mcpReq.signal.throwIfAborted()

      const pending = handleGetVideoInfo(input, youtubeClient, ctx.mcpReq.signal)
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
