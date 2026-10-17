import type { LogLevel } from './types.ts'
import { LOG_LEVELS } from './constants.ts'

/**
 * 文字列がサポート対象のログレベルかを判定する．
 *
 * @param value - 判定する文字列．前後の空白や大文字・小文字は変換しない．
 * @returns `LOG_LEVELS` のいずれかと完全一致すれば `true`．その場合，型を `LogLevel` に絞り込める．
 */
export const isValidLogLevel = (value: string): value is LogLevel =>
  (LOG_LEVELS as readonly string[]).includes(value)
