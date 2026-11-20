import type { youtube_v3 } from '@googleapis/youtube'

import type { Result } from '#src/result/index'
import { success } from '#src/result/index'
import { fetchDefaultAudioLanguage } from '#src/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage'
import { prepareBinary } from '#src/ytDlp/binary/prepareBinary'
import {
  assessSubtitleAvailability,
  type SubtitleAvailability,
} from '#src/ytDlp/subtitles/assessSubtitleAvailability'
import type { SubtitleCandidate } from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import { fetchSelectedWebVtt } from '#src/ytDlp/subtitles/fetchSelectedWebVtt'
import { fetchSubtitleInfo } from '#src/ytDlp/subtitles/fetchSubtitleInfo'
import { selectSubtitleCandidate } from '#src/ytDlp/subtitles/selectSubtitleCandidate'
import { normalizeSubtitleLanguage } from '#src/ytDlp/subtitles/subtitleLanguage'

/** 一覧から判定した停止理由，または取得した字幕 1 件． */
export type VideoSubtitleResult =
  | Exclude<SubtitleAvailability, { status: 'candidates' }>
  | {
      readonly status: 'retrieved'
      readonly videoId: string
      readonly language: string | null
      readonly subtitleType: SubtitleCandidate['subtitleType']
      readonly webVtt: string
    }

const hasMultipleSubtitleLanguages = (candidates: readonly SubtitleCandidate[]): boolean => {
  const languages = new Set(candidates.map(({ language }) => normalizeSubtitleLanguage(language)))
  languages.delete(null)
  return languages.size > 1
}

/**
 * 動画 1 本の字幕一覧を調べ，選んだ字幕と WebVTT 全文を返す．
 *
 * @param videoId - 正規化済みの動画 ID．
 * @param youtubeClient - 既定音声言語の照会に使う共有クライアント．
 * @param signal - 準備から本文取得まで共通の中止・期限のシグナル．
 * @param knownAudioLanguage - 取得済みの既定音声言語．null は未提供を確認済み，省略は未照会．
 * @returns result は取得結果または停止理由を返し，音声言語の照会失敗は元の失敗 Result を返す．
 * cleanup は一覧取得と本文取得の後片付けの結果を返す．開始しなかった処理の値は undefined．
 * @throws 開始前の中止は同期的にその理由を投げる．開始後の中止・準備失敗・yt-dlp の失敗は result の拒否で伝える．
 */
export const fetchVideoSubtitles = (
  videoId: string,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
  knownAudioLanguage?: string | null,
) => {
  signal.throwIfAborted()
  let listCleanup: ReturnType<typeof fetchSubtitleInfo>['cleanup'] | undefined
  let downloadCleanup: ReturnType<typeof fetchSelectedWebVtt>['cleanup'] | undefined

  const acquire = async (): Promise<Result<VideoSubtitleResult>> => {
    const binaryPath = await prepareBinary(signal)
    signal.throwIfAborted()

    const list = fetchSubtitleInfo(binaryPath, videoId, signal)
    listCleanup = list.cleanup
    const info = await list.result
    signal.throwIfAborted()
    const availability = assessSubtitleAvailability(info)
    if (availability.status !== 'candidates') {
      return success(availability)
    }

    const { candidates } = availability
    let audioLanguage = knownAudioLanguage ?? null
    if (knownAudioLanguage === undefined && hasMultipleSubtitleLanguages(candidates)) {
      const lookup = await fetchDefaultAudioLanguage(videoId, youtubeClient, signal)
      signal.throwIfAborted()
      if (!lookup.ok) {
        return lookup
      }
      audioLanguage = lookup.data
    }

    const candidate = selectSubtitleCandidate(candidates, audioLanguage)
    const download = fetchSelectedWebVtt(binaryPath, info, candidate, signal)
    downloadCleanup = download.cleanup
    const webVtt = await download.result
    return success({
      status: 'retrieved',
      videoId,
      language: normalizeSubtitleLanguage(candidate.language),
      subtitleType: candidate.subtitleType,
      webVtt,
    })
  }

  const collectCleanup = async () => ({ list: await listCleanup, download: await downloadCleanup })
  const result = acquire().finally(() => signal.throwIfAborted())
  return { result, cleanup: result.then(collectCleanup, collectCleanup) }
}
