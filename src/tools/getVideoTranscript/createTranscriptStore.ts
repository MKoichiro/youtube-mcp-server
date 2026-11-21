import type { TranscriptSegment } from '#src/ytDlp/transcript/transcriptSegment'

import type { TranscriptData } from './transcriptData.ts'

/** 最後に有効な利用があってから失効するまでの時間．単位はミリ秒． */
export const TRANSCRIPT_STORE_TTL_MS = 30 * 60 * 1000
/** 同時に保持する取得結果の最大件数． */
export const MAX_STORED_TRANSCRIPTS = 100
/** 保持する TranscriptData の JSON を UTF-8 にしたバイト数の合計上限． */
export const MAX_TRANSCRIPT_STORE_BYTES = 64 * 1024 * 1024

/**
 * 保存・参照・成功した利用の記録を分けた，字幕の一時保持 API．
 * save と touch に渡す checkDeadline は，字幕要求が期限切れまたは中止済みならその理由を投げる．
 */
export type TranscriptStore = {
  /**
   * 新しい取得結果をコピーして保存する．ID は取得ごとに発行した UUID v4 を渡す．
   *
   * @returns 保存成功なら true，1 件だけで容量上限を超える場合は false．
   * @throws 既に保持している ID が渡された場合の Error．checkDeadline が投げた理由もそのまま伝える．
   */
  readonly save: (
    transcriptId: string,
    transcript: TranscriptData,
    checkDeadline?: () => void,
  ) => boolean
  /** 有効な保存結果を返す．未保存・失効済みなら null．期限と利用順は更新しない． */
  readonly peek: (transcriptId: string) => TranscriptData | null
  /**
   * ページ生成成功後に保持期限と利用順を更新する．未保存・失効済みなら false．
   * @throws checkDeadline が投げた理由を，利用を更新する前にそのまま伝える．
   */
  readonly touch: (transcriptId: string, checkDeadline?: () => void) => boolean
}

type StoredTranscript = {
  readonly data: TranscriptData
  readonly bytes: number
  readonly lastUsedAt: number
}

/** 保存元を変更せず，保持するオブジェクトを配列・区間・error までコピーして凍結する． */
const copyTranscript = (transcript: TranscriptData, checkDeadline?: () => void): TranscriptData => {
  const segments = transcript.segments.map((segment): TranscriptSegment => {
    checkDeadline?.()
    return Object.freeze(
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
            error: Object.freeze({ message: segment.error.message }),
          },
    )
  })

  return Object.freeze({
    videoId: transcript.videoId,
    language: transcript.language,
    subtitleType: transcript.subtitleType,
    segments: Object.freeze(segments),
  })
}

/**
 * 期限・件数・容量を制限した，プロセス内の字幕保持領域を作る．
 *
 * @remarks
 * save は先頭ページの生成成功後，touch は続きのページ生成成功後に呼ぶ．
 * peek だけでは有効な利用として扱わず，期限や削除順を変更しない．
 * 保存内容は凍結して返し，毎ページの参照で字幕全体をコピーし直さない．
 *
 * 期限切れは各操作時に削除し，容量不足なら最終利用が古い結果から削除する．
 * 単独で容量を超える保存要求は，既存の結果を削除せずに拒否する．
 * 期限を監視するタイマーは作らず，無操作中の期限切れデータは次の操作時に削除する．
 * この関数を呼ぶたびに独立した保持領域になるため，共有には同じインスタンスを渡す．
 *
 * @param now - 単調増加するミリ秒の時計．既定は performance.now．テストでは時計を差し替えられる．
 * @returns 同じ保持領域を操作する save・peek・touch．すべて同期処理．
 */
export const createTranscriptStore = (
  now: () => number = () => performance.now(),
): TranscriptStore => {
  // Map の先頭を最も古い利用，末尾を最も新しい利用として管理する．
  const entries = new Map<string, StoredTranscript>()
  let totalBytes = 0

  const remove = (transcriptId: string, entry: StoredTranscript): void => {
    entries.delete(transcriptId)
    totalBytes -= entry.bytes
  }
  const pruneExpired = (at: number): void => {
    for (const [transcriptId, entry] of entries) {
      if (at - entry.lastUsedAt >= TRANSCRIPT_STORE_TTL_MS) {
        remove(transcriptId, entry)
      }
    }
  }

  return {
    save: (transcriptId, transcript, checkDeadline) => {
      checkDeadline?.()
      if (entries.has(transcriptId)) {
        throw new Error('Expected a new transcript ID for each saved result.')
      }

      const data = copyTranscript(transcript, checkDeadline)
      checkDeadline?.()
      const json = JSON.stringify(data)
      checkDeadline?.()
      const bytes = Buffer.byteLength(json, 'utf8')
      if (bytes > MAX_TRANSCRIPT_STORE_BYTES) {
        checkDeadline?.()
        return false
      }

      const at = now()
      // 期限を確認してから既存の結果を整理し，新しい結果の登録まで同期的に終える．
      checkDeadline?.()
      pruneExpired(at)
      while (
        entries.size >= MAX_STORED_TRANSCRIPTS ||
        totalBytes + bytes > MAX_TRANSCRIPT_STORE_BYTES
      ) {
        const oldest = entries.entries().next().value
        if (oldest === undefined) {
          throw new Error('Expected a stored transcript to remove.')
        }
        remove(oldest[0], oldest[1])
      }

      entries.set(transcriptId, { data, bytes, lastUsedAt: at })
      totalBytes += bytes
      return true
    },
    peek: (transcriptId) => {
      pruneExpired(now())
      return entries.get(transcriptId)?.data ?? null
    },
    touch: (transcriptId, checkDeadline) => {
      const at = now()
      checkDeadline?.()
      pruneExpired(at)
      const entry = entries.get(transcriptId)
      if (entry === undefined) {
        return false
      }

      // 既存キーへの set だけでは順序が変わらないため，削除して末尾へ入れ直す．
      entries.delete(transcriptId)
      entries.set(transcriptId, { ...entry, lastUsedAt: at })
      return true
    },
  }
}
