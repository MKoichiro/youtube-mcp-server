import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'

/**
 * 字幕取得の外部処理を 1 段階だけ実行し，開始・完了を debug で記録する．
 *
 * @remarks
 * 完了ログには段階名，成否または中止，経過時間を記録する．
 * 処理が返した Result や例外，中止理由はログに渡さない．
 *
 * @param stage - 実行ファイルの準備，字幕一覧の取得，字幕本文の取得のいずれか．
 * @param signal - この字幕要求の中止・期限を伝えるシグナル．
 * @param run - この段階を開始し，後片付けとは独立した取得結果を返す関数．
 * @returns この段階が返した Result．
 * @throws 開始前または結果確定時に中止されていればその理由．それ以外の例外はそのまま伝える．
 */
export const runTranscriptStage = async <T>(
  stage: 'prepare' | 'list' | 'download',
  signal: AbortSignal,
  run: () => Promise<Result<T>>,
): Promise<Result<T>> => {
  signal.throwIfAborted()
  const startedAt = performance.now()
  const params = { stage }
  logger.debug('transcript.stage.started', { params })

  let outcome: 'success' | 'failure' = 'failure'
  try {
    const result = await run()
    outcome = result.ok ? 'success' : 'failure'
    return result
  } finally {
    logger.debug('transcript.stage.completed', {
      params,
      outcome: signal.aborted ? 'cancelled' : outcome,
      durationMs: performance.now() - startedAt,
    })
    signal.throwIfAborted()
  }
}
