import type { youtube_v3 } from '@googleapis/youtube'

import {
  createActiveChannelClientProvider,
  type GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'

import { createTranscriptStore } from './getVideoTranscript/createTranscriptStore.ts'
import type { GetVideoTranscriptDependencies } from './getVideoTranscript/handleGetVideoTranscript.ts'

/** 同じサーバープロセスで動画・字幕・再生リストの Tool に渡す依存先． */
export type ToolDependencies = GetVideoTranscriptDependencies & {
  /** 一覧要求ごとに選択中のチャンネルの認可を取得する関数． */
  readonly getActiveChannelClient: GetActiveChannelClient
}

/**
 * 同じサーバープロセスの MCP インスタンスが共有する Tool の依存先を用意する．
 *
 * @remarks
 * stdio または HTTP の起動時に一度呼ぶ．字幕の保持領域と一覧用の認可取得関数をここで作り，
 * HTTP の次の要求でも同じ字幕とアクセストークンのキャッシュを利用できるようにする．
 * 保管庫の読み出しは，一覧のハンドラーが getActiveChannelClient を呼ぶ時点で行う．
 *
 * @param youtubeClient - 起動時に API キーを設定した，動画情報・字幕 Tool 用の YouTube クライアント．
 * @param trackCleanup - 字幕取得の後片付けをプロセスの終了待ちに登録する関数．
 * @returns 動画情報・字幕用のクライアント，字幕の保持領域，後片付けの登録関数，一覧用の認可取得関数．
 */
export const createToolDependencies = (
  youtubeClient: youtube_v3.Youtube,
  trackCleanup: GetVideoTranscriptDependencies['trackCleanup'],
): ToolDependencies => ({
  youtubeClient,
  store: createTranscriptStore(),
  trackCleanup,
  getActiveChannelClient: createActiveChannelClientProvider(),
})
