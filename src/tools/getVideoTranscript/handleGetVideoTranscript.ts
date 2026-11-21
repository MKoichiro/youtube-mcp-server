import type { youtube_v3 } from '@googleapis/youtube'

import { logger } from '#src/logging/index'
import { normalizeVideoId } from '#src/videoId'
import { convertWebVtt } from '#src/ytDlp/transcript/convertWebVtt'

import { createFirstTranscriptPage } from './createFirstTranscriptPage.ts'
import type { TranscriptStore } from './createTranscriptStore.ts'
import { fetchVideoSubtitles } from './fetchVideoSubtitles.ts'
import { readNextTranscriptPage } from './readNextTranscriptPage.ts'
import { runWithTranscriptDeadline } from './runWithTranscriptDeadline.ts'
import type { GetVideoTranscriptInput } from './schema/inputSchema.ts'
import type { TranscriptPageResult } from './transcriptPageResult.ts'

/** サーバー側から字幕 Tool に渡す共有クライアント，保存領域，後片付けの登録先． */
export type GetVideoTranscriptDependencies = {
  readonly youtubeClient: youtube_v3.Youtube
  readonly store: TranscriptStore
  /** 後片付けの Promise を終了待機の対象に同期的に登録する． */
  readonly trackCleanup: (cleanup: Promise<unknown>) => void
}

/**
 * 初回は動画の字幕を取得して先頭ページを返し，続きは保存済み字幕から指定のページを返す．
 *
 * @remarks
 * どちらの要求も，開始からページ生成・保存または利用更新まで 1 回の期限で扱う．
 * 初回は取得を始めた時点で後片付けを登録し，応答には取得結果だけを待つ．
 * 一部を読めなかった区間があれば，初回の変換後に字幕全体での該当区間数を 1 回記録する．
 *
 * @param input - 入力スキーマで検証済みの video または cursor．
 * @param dependencies - 動画の取得・保存と，後片付けの追跡に使う依存先．
 * @param requestSignal - MCP クライアントからの中止を伝えるシグナル．
 * @returns 字幕 1 ページ，または入力・取得・変換・ページ処理・期限超過の失敗結果．
 * @throws クライアントの中止理由や，処理中の想定外の例外をそのまま伝える．
 */
export const handleGetVideoTranscript = (
  input: GetVideoTranscriptInput,
  { youtubeClient, store, trackCleanup }: GetVideoTranscriptDependencies,
  requestSignal: AbortSignal,
): Promise<TranscriptPageResult> =>
  runWithTranscriptDeadline(requestSignal, async (signal, checkDeadline) => {
    if (input.cursor !== undefined) {
      return readNextTranscriptPage(input.cursor, store, checkDeadline)
    }

    const normalized = normalizeVideoId(input.video)
    checkDeadline()
    if (!normalized.ok) {
      return normalized
    }

    const acquisition = fetchVideoSubtitles(normalized.data, youtubeClient, signal)
    trackCleanup(acquisition.cleanup)
    const retrieved = await acquisition.result
    checkDeadline()
    if (!retrieved.ok) {
      return retrieved
    }

    const { videoId, language, subtitleType, webVtt } = retrieved.data
    const converted = convertWebVtt(webVtt, checkDeadline)
    if (!converted.ok) {
      return converted
    }

    const segments = converted.data
    let affectedSegmentCount = 0
    for (const segment of segments) {
      checkDeadline()
      if (segment.error !== undefined) {
        affectedSegmentCount += 1
      }
    }
    checkDeadline()
    if (affectedSegmentCount > 0) {
      logger.warn('transcript.conversion.segment_errors', { params: { affectedSegmentCount } })
    }

    return createFirstTranscriptPage(
      { videoId, language, subtitleType, segments },
      store,
      checkDeadline,
    )
  })
