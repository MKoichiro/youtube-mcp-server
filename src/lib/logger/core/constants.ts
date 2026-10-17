import type { Level } from 'pino'

/**
 * サーバーの終了理由に対応する既定の終了コード．
 *
 * @remarks
 * 起動処理の `stop` が参照する．既に非ゼロの終了コードがあれば，起動処理がその値を優先する．
 */
export const EXIT_CODES = {
  configuration_error: 1,
  connection_closed: 0,
  sigint: 130,
  sigterm: 143,
} as const

/** `LOG_LEVEL` が未設定，空白だけ，またはサポート対象外の場合に採用する最低出力レベル． */
export const LOG_LEVEL_FALLBACK = 'info' satisfies Level

/** 公開ログメソッドと `LOG_LEVEL` の設定でサポートするレベルの一覧． */
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const satisfies readonly Level[]
