import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'

/** `withLogContext` が設定し，ログメソッドが参照する非同期処理ごとの関連情報． */
export const logContext = new AsyncLocalStorage<{ logContextId: string; toolName: string }>()

/**
 * Tool 呼び出しに UUID を割り当て，同じ処理から出すログの関連情報を設定する．
 *
 * @remarks
 * `callback` 内から開始する非同期処理にも同じ `logContextId` と `toolName` を引き継ぐ．
 * 呼び出すたびに新しい ID を作り，同時実行する処理の情報を分離する．
 * ネストした呼び出しから戻ると，直前のコンテキストへ戻る．
 * コンテキストが設定されていない処理のログには，両項目を付けない．
 * 開始・完了の記録，所要時間の計測，例外の捕捉は行わない．
 *
 * @typeParam T - `callback` が返す値または `Promise` の型．
 * @param toolName - ログへ付ける Tool 名．入力値の検証は行わない．
 * @param callback - 関連情報を共有する処理．同期・非同期のどちらも指定できる．
 * @returns `callback` の戻り値．`Promise` も待機・変換せずそのまま返す．
 * @throws `callback` が同期的に投げた例外をそのまま伝える．
 *
 * @example
 * ```ts
 * withLogContext('get-video-info', () => {
 *   logger.info('tool.completed', { outcome: 'success', durationMs: 12 })
 * })
 * ```
 */
export const withLogContext = <T>(toolName: string, callback: () => T): T =>
  logContext.run({ logContextId: randomUUID(), toolName }, callback)
