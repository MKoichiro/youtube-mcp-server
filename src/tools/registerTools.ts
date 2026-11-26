import type { McpServer } from '@modelcontextprotocol/server'

import type { ToolDependencies } from './createToolDependencies.ts'
import { registerGetVideoInfo } from './getVideoInfo/registerGetVideoInfo.ts'
import { registerGetVideoTranscript } from './getVideoTranscript/registerGetVideoTranscript.ts'
import { registerListMyPlaylists } from './listMyPlaylists/registerListMyPlaylists.ts'
import { registerListPlaylistItems } from './listPlaylistItems/registerListPlaylistItems.ts'
import { createToolRunner } from './runTool.ts'

/**
 * 公開するすべての Tool を MCP サーバーへ登録する．
 *
 * @remarks
 * `server` ごとに一度呼ぶ．{@link createToolRunner} で runner を 1 つ作り，同じ runTool を各 Tool の登録関数へ渡す．
 * そのため，どの Tool の実行も同じ runner が追跡し，返す待機関数 1 つで全 Tool の終了を待てる．
 * 登録時には YouTube API を呼ばず，transport の接続やサーバーの起動・終了も行わない．
 * 中止通知や終了期限の管理は行わない．
 *
 * @param server - Tool を登録する `McpServer` のインスタンス．
 * @param dependencies - 起動時に用意した動画・字幕用の依存先と，一覧用の認可取得関数．
 * @returns 呼び出した時点で実行中の Tool が，成功・失敗にかかわらずすべて終了するまで待つ関数．
 * 接続を閉じてから呼ぶ．
 * @throws 同名の Tool が `server` に登録済みの場合，SDK が `Error` を投げる．
 */
export const registerTools = (
  server: McpServer,
  dependencies: ToolDependencies,
): (() => Promise<void>) => {
  const { runTool, waitForTools } = createToolRunner()

  registerGetVideoInfo(server, dependencies.youtubeClient, runTool)
  registerGetVideoTranscript(server, dependencies, runTool)
  registerListMyPlaylists(server, dependencies.getActiveChannelClient, runTool)
  registerListPlaylistItems(server, dependencies.getActiveChannelClient, runTool)

  return waitForTools
}
