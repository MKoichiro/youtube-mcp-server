import { createLoggerFor } from './core/createLoggerFor.ts'

export { abortLogging, shutdownLogging } from './core/loggerManager.ts'
export { withLogContext } from './core/withLogContext.ts'
export { EXIT_CODES } from './core/constants.ts'

/**
 * 出来事を，明示したレベルの JSON 一行として `stderr` へ出力する共有ロガー．
 *
 * @remarks
 * 各メソッドは `event` と省略可能な `LogFields` を受け取り，出力完了を待たずに戻る．
 * `event` は任意の文字列であり，イベント名の登録や検証は行わない．
 * 選んだメソッドのレベルを使い，`AppError.level` や例外の有無からは変更しない．
 * メッセージに使う変数は，`params` の補完規則に従って選び，ログの `variables` に記録する．
 *
 * `withLogContext` 内では，`logContextId` と `toolName` を自動で付ける．
 * 正常・異常のどちらのログにも，呼び出し位置を `source`，その呼び出し経路を `stack` として付ける．
 * `source.file` は Node.js が返すスクリプト名で，通常はファイルのパスまたは URL になる．
 * `source.line` と `source.column` は 1 始まり，`source.function` は関数名で，不明なら空文字を保持する．
 * 呼び出しフレームが取得できなければ `source` を省略する．
 *
 * `error.stack` は渡された `AppError` の作成位置を表す．
 * 元原因は `error.externalCause` に要約し，その `message`・`stack` は失敗分類にかかわらず記録しない．
 * `AppError` と元原因のオブジェクト自体は書き換えない．
 *
 * 初回の呼び出しで環境設定を読み，出力先を初期化する．
 * 最低レベル未満のログは，メッセージ整形やスタック取得の前に除外する．
 * 終了後や出力障害後は記録を受け付けず，整形・直列化の失敗も本処理へ投げない．
 *
 * 設定済み API キーの完全一致部分だけを出力直前に伏せる．
 * 他の秘密情報，キーのエンコード形，プロパティ名は除去しないため，公開可能な内容だけを渡す．
 *
 * @example
 * ```ts
 * logger.info('items.received', {
 *   message: 'Received {count} items.',
 *   params: { count: 2 },
 * })
 * const error = new AppError('YOUTUBE_HTTP_ERROR', { params: { httpStatus: 403 } })
 * logger[error.level]('tool.completed', { outcome: 'failure', error })
 * ```
 */
export const logger = {
  /**
   * `debug` で記録する．既定の最低レベル `info` では出力しない．
   *
   * @param event - 出来事を識別する文字列．
   * @param fields - 記録する追加項目．省略時は空オブジェクト．
   */
  debug: createLoggerFor('debug'),
  /**
   * `info` で記録する．`error` を渡してもレベルは変更しない．
   *
   * @param event - 出来事を識別する文字列．
   * @param fields - 記録する追加項目．省略時は空オブジェクト．
   */
  info: createLoggerFor('info'),
  /**
   * `warn` で記録する．`AppError.level` の値より，このメソッドの指定を優先する．
   *
   * @param event - 出来事を識別する文字列．
   * @param fields - 記録する追加項目．省略時は空オブジェクト．
   */
  warn: createLoggerFor('warn'),
  /**
   * `error` で記録する．`AppError` の指定は必須ではない．
   *
   * @param event - 出来事を識別する文字列．
   * @param fields - 記録する追加項目．省略時は空オブジェクト．
   */
  error: createLoggerFor('error'),
}
