import { describe, expect, it } from 'vitest'
import { readLoggingOptions } from '../../../src/logging/config.ts'
import { loggingConfigSuite } from '../../cases/unit/logging/config.ts'
import { caseRows } from '../../cases/helpers.ts'

const cases = loggingConfigSuite.cases

describe('readLoggingOptions', () => {
  // 環境変数の各入力を引数で渡し，正規化とフォールバックの規則を直接確認する．
  it.each(
    caseRows(cases.configuredLevel, {
      // 前後の空白を取り除いて有効なレベルを受け付ける．
      trimmedDebug: [' debug ', 'debug'] as const,
      // warn は指定どおり採用する．
      warn: ['warn', 'warn'] as const,
      // error は指定どおり採用する．
      error: ['error', 'error'] as const,
      // info は指定どおり採用する．
      info: ['info', 'info'] as const,
      // 未対応の文字列は info へ戻す．
      unsupported: ['invalid', 'info'] as const,
      // 大文字は小文字へ変換せず未対応として扱う．
      uppercase: ['DEBUG', 'info'] as const,
      // 空白だけの設定は info へ戻す．
      whitespace: ['   ', 'info'] as const,
      // 未設定の場合も info を使用する．
      unset: [undefined, 'info'] as const,
    }),
  )('$name', ({ data: [value, expected] }) => {
    const options = readLoggingOptions({ LOG_LEVEL: value })
    expect(options.level).toBe(expected)
  })
})
