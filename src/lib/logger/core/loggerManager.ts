import pino, { type Logger } from 'pino'
import { LOG_LEVEL_FALLBACK } from './constants.ts'
import { isValidLogLevel } from './utils.ts'
import { SERVER_INFO } from '../../../serverInfo.ts'

let pinoLogger: Logger | undefined
let destination: ReturnType<typeof pino.destination> | undefined
let destroyDestination: (() => void) | undefined
let accepting = true
let retries = 0
let closePromise: Promise<void> | undefined
let resolveClose: (() => void) | undefined

/**
 * 共有する出力先を停止済みの状態にし，終了待ちの `Promise` を解決する．
 *
 * @remarks
 * `finish`・`close` の通知時と `abortLogging` の冒頭で使う．
 * 出力先の破棄自体は行わず，参照を外して以後の記録と再初期化を防ぐ．
 */
const complete = (): void => {
  accepting = false
  pinoLogger = undefined
  destination = undefined
  destroyDestination = undefined
  resolveClose?.()
  resolveClose = undefined
}

/**
 * 新規受付を停止し，未出力ログの破棄を試みて終了待ちを解消する．
 *
 * @remarks
 * 出力先の障害時，または起動処理が終了期限を迎えたときに呼ぶ．
 * 未初期化なら出力先を作らず，繰り返し呼んでも再開しない．破棄時の例外は外へ投げない．
 * `stderr` のファイル記述子自体は閉じない．
 * OS へ渡した書き込みや予約済み再試行の取消しは保証しないため，
 * 終了期限を管理する起動処理は，必要に応じてこの呼び出し後にプロセスを終了する．
 */
export const abortLogging = (): void => {
  const destroy = destroyDestination
  complete()
  try {
    destroy?.()
  } catch {
    // ログ出力先の障害を再びログへ記録しない．
  }
}

/**
 * `stderr` の非同期出力先と Pino を生成し，環境変数の設定を読み込む．
 *
 * @remarks
 * `getPinoLogger` の初回呼び出しで実行し，以後の環境変数変更は反映しない．
 * `LOG_LEVEL` は `trim` 後の `debug`・`info`・`warn`・`error` だけを採用し，その他は `info` とする．
 * `YOUTUBE_API_KEY` も `trim` して読み取る．空でなければ，
 * 出力する JSON の文字列値に含まれるキーの完全一致部分を `[Redacted]` へ置換する．
 * プロパティ名，URL エンコード形，別の秘密情報を判定・除去する機能は持たない．
 *
 * 未出力バッファは 256 KiB までとし，容量超過時は新しいログ一件を捨てる．
 * `EAGAIN`・`EBUSY` は最大 3 回再試行し，`drain` の通知時に回数を戻す．
 * 初期化中の例外や出力先の障害を受けると，`abortLogging` で受付と出力を停止する．
 */
const initialize = (): void => {
  try {
    // ログ出力先など設定
    destination = pino.destination({
      dest: process.stderr.fd,
      // 非同期でログ出力（キューに追加）
      sync: false,
      // 0 だけたまったら（＝即時）出力（キューに追加）
      minLength: 0,
      // 未出力データを最大 256 KiB 保持．超過する新しい書き込みは捨てられる．
      maxLength: 256 * 1024,
      // EAGAIN 時：出力先が有効な間，最大 3 回の再試行を許可する
      retryEAGAIN: () => destroyDestination !== undefined && retries++ < 3,
    })

    // Pino は EPIPE 時に destroy を何もしない関数へ差し替えるため，元の公開メソッドをキャッシュする．
    destroyDestination = destination.destroy.bind(destination)

    // ロガーのライフサイクルイベント発生時の挙動を定義
    destination.on('error', abortLogging)
    destination.on('close', complete)
    destination.on('finish', complete)
    // キューのログを出力し終えたところで再試行回数をリセットする
    destination.on('drain', () => {
      retries = 0
    })

    // 環境変数からログレベルと API キーを取得
    const configuredLevel = process.env.LOG_LEVEL?.trim()
    const level =
      configuredLevel !== undefined && isValidLogLevel(configuredLevel)
        ? configuredLevel
        : LOG_LEVEL_FALLBACK
    const apiKey = process.env.YOUTUBE_API_KEY?.trim()

    // ロガーを発行
    const created = pino(
      {
        level,
        base: { name: SERVER_INFO.name, serverVersion: SERVER_INFO.version, pid: process.pid },
        hooks: {
          // 例外の message・stack・cause に含まれる設定済みキーも，JSON を壊さず伏せる．
          streamWrite: (line) =>
            apiKey
              ? JSON.stringify(JSON.parse(line), (_key, value: unknown) =>
                  typeof value === 'string' ? value.replaceAll(apiKey, '[Redacted]') : value,
                ) + '\n'
              : line,
        },
      },
      destination,
    )

    if (accepting) {
      pinoLogger = created
    }
  } catch {
    abortLogging()
  }
}

/**
 * ログ受付中に限り，共有する Pino インスタンスを返す．
 *
 * @remarks
 * `createLoggerFor` で生成したログメソッドから呼ぶ内部入口．初回に `initialize` を実行する．
 * 初期化失敗，出力障害，終了開始後は `undefined` を返し，再初期化しない．
 * 返された Pino はこのモジュールが所有し，利用側では終了や設定変更を行わない．
 *
 * @returns 記録に使う Pino インスタンス，または受付停止を表す `undefined`．
 *
 * @internal
 */
export const getPinoLogger = (): Logger | undefined => {
  if (!accepting) {
    return undefined
  }
  if (pinoLogger === undefined) {
    initialize()
  }
  return pinoLogger
}

/**
 * 新規受付を停止し，受付済みログの出力先が終了するまで待つ．
 *
 * @remarks
 * 出力先へ `end` を要求し，`finish`・`close` の通知で待機を解消する．
 * 繰り返し呼ぶと同じ `Promise` を返す．未初期化なら出力先を作らず直ちに解決する．
 * 出力障害や `abortLogging` でも待機を解消するため，ログがすべて書き出されたことは保証しない．
 * `stderr` のファイル記述子は閉じず，この関数だけでは待機の時間上限を設定しない．
 * 起動処理が全体の終了期限を管理し，期限を超えた場合は `abortLogging` を呼ぶ．
 *
 * @returns 出力先の終了，障害，または中断で解決する `Promise`．
 */
export const shutdownLogging = (): Promise<void> => {
  if (closePromise !== undefined) {
    return closePromise
  }
  accepting = false
  closePromise = new Promise<void>((resolve) => {
    if (destination === undefined) {
      resolve()
      return
    }
    resolveClose = resolve
    try {
      // minLength: 0 の flush は進行中の書き込みを待たないため，end の完了通知を使う．
      destination.end()
    } catch {
      abortLogging()
    }
  })
  return closePromise
}
