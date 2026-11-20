import { z } from 'zod'

import type { TranscriptCursorPayload } from './transcriptCursor.ts'

/** カーソル文字列の上限．生成する形式は ASCII 文字だけを使う． */
export const MAX_TRANSCRIPT_CURSOR_LENGTH = 256

// 外側と position の両方で，必須項目の欠落と未知の項目を拒否する．
const cursorPayloadSchema: z.ZodType<TranscriptCursorPayload> = z.strictObject({
  version: z.literal(1),
  transcriptId: z.uuid({ version: 'v4' }),
  position: z.strictObject({
    segmentIndex: z.int().nonnegative(),
    textOffset: z.int().nonnegative(),
  }),
})

/** 検証済みの内容を，キーの順序と表記を固定して文字列化する． */
const serializeTranscriptCursor = (payload: TranscriptCursorPayload): string => {
  const data: TranscriptCursorPayload = {
    version: payload.version,
    transcriptId: payload.transcriptId,
    position: {
      segmentIndex: payload.position.segmentIndex,
      textOffset: payload.position.textOffset,
    },
  }

  return Buffer.from(JSON.stringify(data), 'utf8').toString('base64url')
}

/**
 * 保存結果の識別子と再開位置を，続きの取得に使うカーソル文字列へ変換する．
 *
 * @remarks
 * オブジェクトを作ったときのキー順にかかわらず，同じ内容は同じ文字列になる．
 * 保存結果の存在，区間と本文の範囲，書記素の境界は確認しない．
 * 内容の暗号化・署名，保存や利用時刻の更新も行わない．
 *
 * @param payload - 形式の版，取得結果 ID，再開位置．
 * @returns パディングを付けない base64url の文字列．
 * @throws 版，UUID，位置の数値，またはオブジェクトの項目が不正な場合の ZodError．
 */
export const encodeTranscriptCursor = (payload: TranscriptCursorPayload): string =>
  serializeTranscriptCursor(cursorPayloadSchema.parse(payload))

/**
 * カーソル文字列の形式を検証し，保存結果の識別子と再開位置を復元する．
 *
 * @remarks
 * encodeTranscriptCursor が生成する表記だけを受け付ける．
 * 空白・パディング・余計な項目・JSON のキー順変更や重複は受け付けない．
 * 位置の数値は非負の安全な整数とし，文字列から数値への変換は行わない．
 * 保存結果の存在，区間と本文の範囲，書記素の境界は，復元した後で別に確認する．
 *
 * @param cursor - クライアントから受け取ったカーソル文字列．
 * @returns 形式が正しければ内容，形式が不正なら null．
 */
export const decodeTranscriptCursor = (cursor: string): TranscriptCursorPayload | null => {
  if (
    cursor.length === 0 ||
    cursor.length > MAX_TRANSCRIPT_CURSOR_LENGTH ||
    /[^A-Za-z0-9_-]/.test(cursor)
  ) {
    return null
  }

  let data: unknown
  try {
    data = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
  } catch {
    return null
  }

  const result = cursorPayloadSchema.safeParse(data)
  if (!result.success) {
    return null
  }

  // Buffer の復号だけでは，余分なビットや表記の違いまで拒否できない．
  // 内容から再生成し，受け付ける表記を生成時と同じ形に限定する．
  if (serializeTranscriptCursor(result.data) !== cursor) {
    return null
  }

  return result.data
}
