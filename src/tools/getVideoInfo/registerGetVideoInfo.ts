import type { youtube_v3 } from '@googleapis/youtube'
import type { McpServer } from '@modelcontextprotocol/server'

import type { RunTool } from '#src/tools/runTool'

import { handleGetVideoInfo } from './handleGetVideoInfo.ts'
import {
  GET_VIDEO_INFO_DEFAULTS,
  getVideoInfoInputSchema,
  MAX_VIDEO_INPUTS,
  MIN_VIDEO_INPUTS,
} from './schema/inputSchema.ts'
import { getVideoInfoOutputSchema } from './schema/structuredContentSchema.ts'

/** 登録と実行時のログで共有する Tool の名前． */
const TOOL_NAME = 'get-video-info'

/**
 * `get-video-info` の入出力スキーマと実行関数を，MCP サーバーへ登録する．
 *
 * @remarks
 * `server` ごとに一度呼ぶ．Tool の説明と `readOnlyHint` を公開し，
 * 実行要求を受けると，SDK が要求ごとに提供する `ctx.mcpReq.signal` とともに，
 * 検証済みの入力と共有する `youtubeClient` で {@link handleGetVideoInfo} を呼ぶ処理を runTool へ渡す．
 * 配列の形式や件数が不正な入力は SDK のスキーマ検証で拒否し，動画形式の検証と取得は `handleGetVideoInfo` に委譲する．
 * 開始前の中止の確認，ログ，`Result` から MCP 応答への変換，実行中の処理の追跡は runTool が担当する．
 * 要求のキャンセルや接続切断では，SDK が signal を中止する．
 * アプリは中止を伝播させ，キャンセル済み要求への応答を送信しない処理は SDK に委ねる．
 * 登録時には YouTube API を呼ばず，transport の接続やサーバーの起動・終了も行わない．
 *
 * @param server - Tool を登録する `McpServer` のインスタンス．
 * @param youtubeClient - 起動時に API キーを設定した，共有する YouTube クライアント．
 * 登録した Tool の実行関数に保持させ，要求ごとに同じインスタンスを渡す．
 * @param runTool - registerTools が作った runner の実行関数．全 Tool で共有し，実行中の処理を追跡させる．
 * @throws 同名の Tool が `server` に登録済みの場合，SDK が `Error` を投げる．
 */
export const registerGetVideoInfo = (
  server: McpServer,
  youtubeClient: youtube_v3.Youtube,
  runTool: RunTool,
): void => {
  server.registerTool(
    TOOL_NAME,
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
    (input, ctx) =>
      runTool(TOOL_NAME, ctx.mcpReq.signal, (requestSignal) =>
        handleGetVideoInfo(input, youtubeClient, requestSignal),
      ),
  )
}
