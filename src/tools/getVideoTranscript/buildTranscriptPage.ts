import type { TranscriptSegment } from '#src/ytDlp/transcript/transcriptSegment'

import { countTranscriptJsonCharacters } from './countTranscriptJsonCharacters.ts'
import { sliceTranscriptText } from './sliceTranscriptText.ts'
import type { TranscriptPosition } from './transcriptCursor.ts'
import { encodeTranscriptCursor } from './transcriptCursorCodec.ts'
import type { TranscriptData } from './transcriptData.ts'
import type { TranscriptPage, TranscriptPageSegment } from './transcriptPage.ts'

/** 返却データ全体を JSON 化したときの，1 ページの書記素数の上限． */
export const MAX_TRANSCRIPT_PAGE_CHARACTERS = 50_000

/** 保存元の区間と error の可変な参照を，返却ページへ渡さない． */
const copySegment = (segment: TranscriptSegment): TranscriptSegment =>
  segment.error === undefined
    ? {
        startSeconds: segment.startSeconds,
        endSeconds: segment.endSeconds,
        text: segment.text,
      }
    : {
        startSeconds: segment.startSeconds,
        endSeconds: segment.endSeconds,
        text: segment.text,
        error: { message: segment.error.message },
      }

/**
 * 保存済み字幕の指定位置から，文字数上限以内の返却ページを作る．
 *
 * @remarks
 * 通常の区間は丸ごと入れ，単独でも収まらない先頭区間だけ本文を分割する．
 * 分割の続きでは，最後の断片にも partial: true を付ける．
 * 区間ごとの計数を再利用し，完成した JSON でも上限を確認する．
 * 次の区間を追加すると終端になりカーソルが短くなる場合も確認する．
 * 保存元を書き換えず，取得結果 ID の発行・保存・利用時刻の更新は行わない．
 *
 * @param transcript - ページ分割前の字幕データ．
 * @param transcriptId - この保存結果に発行済みの UUID v4．
 * @param position - 読出し位置．省略すると先頭．保存結果に照らして検証した位置を渡す．
 * @param checkDeadline - 字幕要求が期限切れまたは中止済みなら，その理由を投げる関数．
 * @returns 完成ページ．文字数上限内のページを作れない場合は null．
 * 空の字幕は，空配列と nextCursor: null のページを返す．
 * @throws 読出し位置が不正な場合の RangeError．checkDeadline が投げた理由もそのまま伝える．
 */
export const buildTranscriptPage = (
  transcript: TranscriptData,
  transcriptId: string,
  position: TranscriptPosition = { segmentIndex: 0, textOffset: 0 },
  checkDeadline?: () => void,
): TranscriptPage | null => {
  checkDeadline?.()
  const limit = MAX_TRANSCRIPT_PAGE_CHARACTERS
  const countCharacters = (value: TranscriptPage | TranscriptPageSegment): number =>
    countTranscriptJsonCharacters(value, limit, checkDeadline)
  const createPage = (
    segments: readonly TranscriptPageSegment[],
    nextCursor: string | null,
  ): TranscriptPage => ({
    videoId: transcript.videoId,
    language: transcript.language,
    subtitleType: transcript.subtitleType,
    segments,
    nextCursor,
  })
  const finishPage = (page: TranscriptPage): TranscriptPage | null =>
    countCharacters(page) <= limit ? page : null
  const createCursor = (segmentIndex: number, textOffset: number): string =>
    encodeTranscriptCursor({
      version: 1,
      transcriptId,
      position: { segmentIndex, textOffset },
    })

  const { segmentIndex, textOffset } = position
  if (!Number.isSafeInteger(segmentIndex) || segmentIndex < 0) {
    throw new RangeError('Expected a nonnegative safe integer for the segment index.')
  }
  if (transcript.segments.length === 0 && segmentIndex === 0 && textOffset === 0) {
    return finishPage(createPage([], null))
  }

  const first = transcript.segments[segmentIndex]
  if (first === undefined) {
    throw new RangeError('Expected the segment index to identify an existing segment.')
  }
  if (
    (first.text === null && textOffset !== 0) ||
    (first.text !== null && textOffset > 0 && textOffset >= first.text.length)
  ) {
    throw new RangeError('Expected the text offset to identify unread text.')
  }
  const firstSlice = first.text === null ? null : sliceTranscriptText(first.text, textOffset, limit)

  // [] に区間の JSON オブジェクトとコンマを挿入するため，この境界では計数を加算できる．
  const frameChars = countCharacters(createPage([], null))
  if (frameChars > limit) {
    return null
  }
  const fits = (segmentChars: number, segmentCount: number, nextCursor: string | null): boolean => {
    // base64url は ASCII だけなので，null の 4 文字を引用符付き文字列へ置き換えた差を加える．
    const cursorChars = nextCursor === null ? 0 : nextCursor.length - 2
    return frameChars + segmentChars + Math.max(0, segmentCount - 1) + cursorChars <= limit
  }

  const segments: TranscriptPageSegment[] = []
  let segmentChars = 0
  let acceptedCount = 0
  let acceptedCursor: string | null = null

  for (let index = segmentIndex; index < transcript.segments.length; index += 1) {
    checkDeadline?.()
    const original = transcript.segments[index]
    if (original === undefined) {
      throw new RangeError('Expected a transcript without missing segments.')
    }
    const textSlice =
      index === segmentIndex
        ? firstSlice
        : original.text === null
          ? null
          : sliceTranscriptText(original.text, 0, limit)

    // 本文だけで上限を超える区間は，全文を JSON 化せず分割処理へ回す．
    if (textSlice !== null && textSlice.nextTextOffset !== null) {
      break
    }

    const copied = copySegment(original)
    const segment: TranscriptPageSegment =
      index === segmentIndex && textOffset > 0 && textSlice !== null
        ? { ...copied, text: textSlice.text, partial: true }
        : copied
    const nextSegmentChars = segmentChars + countCharacters(segment)
    if (!fits(nextSegmentChars, segments.length + 1, null)) {
      break
    }
    segments.push(segment)
    segmentChars = nextSegmentChars

    const nextCursor = index + 1 === transcript.segments.length ? null : createCursor(index + 1, 0)
    if (fits(segmentChars, segments.length, nextCursor)) {
      acceptedCount = segments.length
      acceptedCursor = nextCursor
    }
    // 実際のカーソルでは超過しても，残り全部と null なら収まる可能性があるため走査を続ける．
  }

  checkDeadline?.()
  if (acceptedCount > 0) {
    return finishPage(createPage(segments.slice(0, acceptedCount), acceptedCursor))
  }
  if (first.text === null || firstSlice === null || firstSlice.text.length === 0) {
    return null
  }

  // 先頭区間を単独でも返せない場合だけ，本文を分割する．
  const copied = copySegment(first)
  let lower = 1
  let upper = limit
  let bestPage: TranscriptPage | null = null

  while (lower <= upper) {
    checkDeadline?.()
    const middle = Math.floor((lower + upper) / 2)
    const fragmentText = sliceTranscriptText(firstSlice.text, 0, middle).text
    const nextTextOffset = textOffset + fragmentText.length

    // 元の区間の末尾候補は上で確認済み．ここでは同一区間内の続きだけを探索する．
    if (nextTextOffset === first.text.length) {
      upper = middle - 1
      continue
    }

    const fragment: TranscriptPageSegment = { ...copied, text: fragmentText, partial: true }
    const nextCursor = createCursor(segmentIndex, nextTextOffset)
    if (fits(countCharacters(fragment), 1, nextCursor)) {
      bestPage = createPage([fragment], nextCursor)
      lower = middle + 1
    } else {
      upper = middle - 1
    }
  }

  checkDeadline?.()
  return bestPage === null ? null : finishPage(bestPage)
}
