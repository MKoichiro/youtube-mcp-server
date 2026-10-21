import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { getVideoInfo } from './getVideoInfo.ts'
import { videoInfoSchema } from '../youtube/videoInfoSchema.ts'

/**
 * `get-video-info` が受け付ける，引数オブジェクトの形式．
 *
 * @remarks
 * `video` キーを必須の文字列として検証する．このスキーマでは空文字も許可する．
 * URL の対応範囲や動画 ID の形式は，実行時に `getVideoInfo` 内の `normalizeVideoId` が検証する．
 * API キーはサーバー設定から渡すため，MCP クライアント向けの入力には含めない．
 */
const videoInfoInputSchema = z.object({
  video: z.string().describe('A YouTube watch URL, youtu.be URL, or 11-character video ID.'),
})

/**
 * `get-video-info` の入出力スキーマと実行関数を，MCP サーバーへ登録する．
 *
 * @remarks
 * `server` ごとに一度呼ぶ．Tool の説明と `readOnlyHint` を公開し，
 * 実行要求を受けると入力の `video`，サーバー側の `apiKey`，
 * SDK が要求ごとに提供する `ctx.mcpReq.signal` を {@link getVideoInfo} へ渡す．
 * 文字列以外の入力は SDK のスキーマ検証で拒否し，動画形式の検証と取得は `getVideoInfo` に委譲する．
 * Tool 実行の応答は `getVideoInfo` が生成し，成功時は構造化データとテキスト，失敗時はエラーテキストを返す．
 * 要求のキャンセルや接続切断では，SDK が signal を中止する．
 * アプリは中止を伝播させ，キャンセル済み要求への応答を送信しない処理は SDK に委ねる．
 * 登録時には YouTube API を呼ばず，transport の接続やサーバーの起動・終了も行わない．
 *
 * @param server - Tool を登録する `McpServer` のインスタンス．
 * @param apiKey - 起動処理で空文字の検証と trim を済ませた YouTube Data API のキー．
 * この関数では再検証せず，Tool の実行関数に保持させる．
 * @returns 登録後に戻る．Tool の実行結果は，後の MCP 要求に対して `getVideoInfo` が返す．
 * @throws 同名の Tool が `server` に登録済みの場合，SDK が `Error` を投げる．
 */
export const registerGetVideoInfo = (server: McpServer, apiKey: string): void => {
  server.registerTool(
    'get-video-info',
    {
      title: 'Get YouTube video information',
      description: 'Get metadata for a public YouTube video from a video URL or video ID.',
      inputSchema: videoInfoInputSchema,
      outputSchema: videoInfoSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    ({ video }, ctx) => getVideoInfo(video, apiKey, ctx.mcpReq.signal),
  )
}
