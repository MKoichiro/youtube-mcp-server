import type { youtube_v3 } from '@googleapis/youtube'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { fetchDefaultAudioLanguage } from '#src/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage'
import { prepareBinary } from '#src/ytDlp/binary/prepareBinary'
import { YtDlpOutputLimitError } from '#src/ytDlp/process/observeYtDlpProcess'
import { assessSubtitleAvailability } from '#src/ytDlp/subtitles/assessSubtitleAvailability'
import type { SubtitleCandidate } from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import { fetchSelectedWebVtt } from '#src/ytDlp/subtitles/fetchSelectedWebVtt'
import { fetchSubtitleInfo } from '#src/ytDlp/subtitles/fetchSubtitleInfo'
import { selectSubtitleCandidate } from '#src/ytDlp/subtitles/selectSubtitleCandidate'
import { normalizeSubtitleLanguage } from '#src/ytDlp/subtitles/subtitleLanguage'

import { runTranscriptStage } from './runTranscriptStage.ts'

/** 選択して取得した字幕 1 件． */
export type VideoSubtitleResult = {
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

// 超過したストリームと上限値に，コマンドを呼んだ箇所で分かる取得段階を補う．
const mapSubtitleCommandFailure = (stage: 'list' | 'download', cause: unknown) => {
  if (!(cause instanceof YtDlpOutputLimitError)) {
    throw cause
  }
  return failure(EN.TRANSCRIPT_PROCESS_OUTPUT_TOO_LARGE, {
    params: { stage, stream: cause.stream, limitBytes: cause.limitBytes },
    cause,
  })
}

/** 後片付けを確認できなかった段階だけを記録し，元の結果を返す． */
const reportCleanup = <T extends { readonly status: 'closed' | 'unconfirmed' }>(
  stage: 'list' | 'download',
  state: T,
): T => {
  if (state.status === 'unconfirmed') {
    logger.warn('transcript.cleanup.unconfirmed', { params: { stage } })
  }
  return state
}

/**
 * 動画 1 本の字幕一覧を調べ，選んだ字幕と WebVTT 全文を返す．
 *
 * @remarks
 * 実行した準備・一覧取得・本文取得について，開始・完了と所要時間を段階ごとに記録する．
 * 既定音声言語の照会には YouTube Data API の通信ログを使う．
 * 一覧・本文の後片付けが unconfirmed になった場合は，その段階名を warn で 1 回記録する．
 *
 * @param videoId - 正規化済みの動画 ID．
 * @param youtubeClient - 既定音声言語の照会に使う共有クライアント．
 * @param signal - 準備から本文取得まで共通の中止・期限のシグナル．
 * @param knownAudioLanguage - 取得済みの既定音声言語．null は未提供を確認済み，省略は未照会．
 * @returns result は取得できた字幕を成功として返す．一覧から選択に進めない場合は，停止理由に対応する失敗を返す．
 * 配布物または保存先を特定できない場合は，prepareBinary の失敗 Result を返す．
 * コマンドの異常終了，一覧 JSON の不正，WebVTT 本文の上限超過・署名不正は，各取得関数の失敗 Result を返す．
 * 一覧取得・本文取得でコマンドの出力上限を超えた場合は，取得段階と上限を超えた出力を示す失敗を返す．
 * 選んだ字幕に URL 付きの WebVTT 形式がない場合は，本文取得を始めずに TRANSCRIPT_WEBVTT_UNAVAILABLE を返す．
 * 既定音声言語の照会に失敗した場合は，その失敗 Result を返す．
 * cleanup は一覧取得と本文取得の後片付けの結果を返す．開始しなかった処理の値は undefined．
 * @throws 開始前の中止は同期的にその理由を投げる．開始後の中止は result がその理由で拒否される．
 * 公開エラーに分類していない準備・取得時の例外も result の拒否で伝える．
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
    const prepared = await runTranscriptStage('prepare', signal, () => prepareBinary(signal))
    signal.throwIfAborted()
    if (!prepared.ok) {
      return prepared
    }
    const binaryPath = prepared.data

    const listResult = await runTranscriptStage('list', signal, () => {
      const list = fetchSubtitleInfo(binaryPath, videoId, signal)
      listCleanup = list.cleanup.then((state) => reportCleanup('list', state))
      return list.result.catch((cause: unknown) => mapSubtitleCommandFailure('list', cause))
    })
    signal.throwIfAborted()
    if (!listResult.ok) {
      return listResult
    }
    const info = listResult.data
    const availability = assessSubtitleAvailability(info)
    switch (availability.status) {
      case 'live':
      case 'upcoming':
        return failure(EN.TRANSCRIPT_STREAM_UNAVAILABLE, { params: { state: availability.status } })
      case 'unknown-live-status':
        return failure(EN.TRANSCRIPT_LIVE_STATUS_UNKNOWN)
      case 'archive-processing':
        return failure(EN.TRANSCRIPT_ARCHIVE_PROCESSING)
      case 'no-subtitles':
        return failure(EN.TRANSCRIPT_NO_SUBTITLES)
      case 'missing-list':
        return failure(EN.TRANSCRIPT_LIST_MISSING, {
          params: { subtitleType: availability.subtitleType },
        })
      case 'unresolved-tags':
        return failure(EN.TRANSCRIPT_CANDIDATES_UNRESOLVED, {
          params: { subtitleType: availability.subtitleType },
        })
      case 'candidates':
        break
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
    if (candidate.vttFormats.length === 0) {
      return failure(EN.TRANSCRIPT_WEBVTT_UNAVAILABLE)
    }

    const downloadResult = await runTranscriptStage('download', signal, () => {
      const download = fetchSelectedWebVtt(binaryPath, info, candidate, signal)
      downloadCleanup = download.cleanup.then((state) => reportCleanup('download', state))
      return download.result.catch((cause: unknown) => mapSubtitleCommandFailure('download', cause))
    })
    if (!downloadResult.ok) {
      return downloadResult
    }
    return success({
      status: 'retrieved',
      videoId,
      language: normalizeSubtitleLanguage(candidate.language),
      subtitleType: candidate.subtitleType,
      webVtt: downloadResult.data,
    })
  }

  const collectCleanup = async () => ({ list: await listCleanup, download: await downloadCleanup })
  const result = acquire().finally(() => signal.throwIfAborted())
  return { result, cleanup: result.then(collectCleanup, collectCleanup) }
}
