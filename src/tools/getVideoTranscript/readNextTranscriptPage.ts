import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'

import { buildTranscriptPage, MAX_TRANSCRIPT_PAGE_CHARACTERS } from './buildTranscriptPage.ts'
import type { TranscriptStore } from './createTranscriptStore.ts'
import type { TranscriptPosition } from './transcriptCursor.ts'
import { decodeTranscriptCursor } from './transcriptCursorCodec.ts'
import type { TranscriptData } from './transcriptData.ts'
import type { TranscriptPageResult } from './transcriptPageResult.ts'

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })

/** 形式検証済みの位置が，保存済み字幕の区間先頭または本文の書記素先頭を指すか確認する． */
const isReadablePosition = (transcript: TranscriptData, position: TranscriptPosition): boolean => {
  const segment = transcript.segments[position.segmentIndex]
  if (segment === undefined) {
    return false
  }
  if (position.textOffset === 0) {
    return true
  }

  const text = segment.text
  return (
    text !== null &&
    position.textOffset < text.length &&
    segmenter.segment(text).containing(position.textOffset)?.index === position.textOffset
  )
}

/**
 * カーソルが指す保存結果から続きのページを作り，成功した利用を記録して返す．
 *
 * @remarks
 * カーソルの形式を復元してから，保存結果の存在と本文内の位置を検証する．
 * null・空の本文を持つ区間も位置 0 から読めるが，本文末尾だけを指す位置は受け付けない．
 * 同じカーソルを再使用しても読出し位置を進めず，同じページを作る．
 * ページ生成に失敗した場合は touch を呼ばず，期限と利用順を更新しない．
 * 生成中に失効して touch が失敗した場合も，そのページは返さない．
 * 参照から利用更新までは同期処理とし，途中に await を挟まない．
 *
 * @param cursor - 続きの取得要求で受け取ったカーソル文字列．
 * @param store - 初回の取得結果を保存した，同じ字幕保持領域．
 * @param checkDeadline - 字幕要求が期限切れまたは中止済みなら，その理由を投げる関数．
 * @returns 続きのページ，またはカーソル不正・参照不能・ページ容量超過の失敗結果．
 * @throws checkDeadline が投げた理由や，想定外の例外をそのまま伝える．
 */
export const readNextTranscriptPage = (
  cursor: string,
  store: TranscriptStore,
  checkDeadline?: () => void,
): TranscriptPageResult => {
  checkDeadline?.()
  const payload = decodeTranscriptCursor(cursor)
  checkDeadline?.()
  if (payload === null) {
    return failure(EN.INPUT_INVALID_TRANSCRIPT_CURSOR)
  }

  const transcript = store.peek(payload.transcriptId)
  checkDeadline?.()
  if (transcript === null) {
    return failure(EN.TRANSCRIPT_RESULT_UNAVAILABLE)
  }
  const readable = isReadablePosition(transcript, payload.position)
  checkDeadline?.()
  if (!readable) {
    return failure(EN.INPUT_INVALID_TRANSCRIPT_CURSOR)
  }

  const page = buildTranscriptPage(
    transcript,
    payload.transcriptId,
    payload.position,
    checkDeadline,
  )
  if (page === null) {
    return failure(EN.TRANSCRIPT_PAGE_TOO_LARGE, {
      params: { limitCharacters: MAX_TRANSCRIPT_PAGE_CHARACTERS },
    })
  }
  if (!store.touch(payload.transcriptId, checkDeadline)) {
    return failure(EN.TRANSCRIPT_RESULT_UNAVAILABLE)
  }
  return success(page)
}
