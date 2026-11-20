/** 比較用の言語コード．例えば en-US なら full は en-US，primary は en． */
export type LanguageCode = { readonly full: string; readonly primary: string }

/**
 * 字幕や既定音声の言語コードを，完全一致と基本言語の一致を判定できる形にする．
 *
 * @param value - 取得元の言語コード．未提供の場合は null．
 * @returns 正規化した完全なコードと基本言語．言語を特定できない場合は null．
 */
export const readLanguageCode = (value: string | null): LanguageCode | null => {
  if (value === null) {
    return null
  }
  try {
    const locale = new Intl.Locale(value.trim())
    const primary = locale.language
    // und は undetermined（言語不明）を表すため，基本言語が取得できない場合と同じく null を返す．
    if (!primary || primary === 'und') {
      return null
    }
    return { full: locale.toString(), primary }
  } catch (cause) {
    if (cause instanceof RangeError) {
      return null
    }
    throw cause
  }
}

/** 比較と返却に使う字幕言語の正規形．言語を特定できない場合は null． */
export const normalizeSubtitleLanguage = (value: string | null): string | null =>
  readLanguageCode(value)?.full ?? null
