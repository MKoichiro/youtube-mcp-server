import { randomUUID } from 'node:crypto'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'

import { buildTranscriptPage, MAX_TRANSCRIPT_PAGE_CHARACTERS } from './buildTranscriptPage.ts'
import { MAX_TRANSCRIPT_STORE_BYTES, type TranscriptStore } from './createTranscriptStore.ts'
import type { TranscriptData } from './transcriptData.ts'
import type { TranscriptPageResult } from './transcriptPageResult.ts'

/**
 * 新しい取得結果の先頭ページを作り，字幕全体の保存に成功してから返す．
 *
 * @remarks
 * 取得ごとに別の ID を発行し，同じ動画の過去の取得結果へ上書きしない．
 * ページ生成に失敗した場合は save を呼ばず，既存結果の容量整理を起こさない．
 * 続きがないページや空の字幕も，初回の取得結果として同じ保存制限を適用する．
 * YouTube からの取得と WebVTT の変換は，この関数を呼ぶ前に完了させる．
 *
 * @param transcript - 取得・変換を終えた，ページ分割前の字幕データ．
 * @param store - サーバーで共有する字幕保持領域．この関数内では新しく作らない．
 * @param checkDeadline - 字幕要求が期限切れまたは中止済みなら，その理由を投げる関数．
 * @returns 保存済み字幕の先頭ページ，またはページ・保存容量の超過を示す失敗結果．
 * @throws checkDeadline が投げた理由や，想定外の例外をそのまま伝える．
 */
export const createFirstTranscriptPage = (
  transcript: TranscriptData,
  store: TranscriptStore,
  checkDeadline?: () => void,
): TranscriptPageResult => {
  checkDeadline?.()
  const transcriptId = randomUUID()
  const page = buildTranscriptPage(transcript, transcriptId, undefined, checkDeadline)
  if (page === null) {
    return failure(EN.TRANSCRIPT_PAGE_TOO_LARGE, {
      params: { limitCharacters: MAX_TRANSCRIPT_PAGE_CHARACTERS },
    })
  }
  if (!store.save(transcriptId, transcript, checkDeadline)) {
    return failure(EN.TRANSCRIPT_STORE_LIMIT_EXCEEDED, {
      params: { limitBytes: MAX_TRANSCRIPT_STORE_BYTES },
    })
  }
  return success(page)
}
