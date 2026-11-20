/** 自動生成側の一覧にある 1 形式の取得 URL から判別できた内容． */
export type AutomaticCaptionSource =
  | { readonly kind: 'original'; readonly language: string | null }
  | { readonly kind: 'translated' }
  | { readonly kind: 'unknown' }

/**
 * yt-dlp の automatic_captions にある 1 形式の URL を調べる．
 *
 * @remarks
 * YouTube の timedtext URL では，tlang は翻訳先，kind=asr は音声認識による字幕を示す．
 * 原字幕の言語には lang を使う．en-orig などの一覧タグとは別の値である．
 *
 * @param formatUrl - 形式の url フィールド．省略または null の場合も受け付ける．
 * @returns 原字幕ならその言語（不明なら null），自動翻訳なら translated，判別できなければ unknown．
 */
export const classifyAutomaticCaptionUrl = (
  formatUrl: string | null | undefined,
): AutomaticCaptionSource => {
  const url = formatUrl ? URL.parse(formatUrl) : null
  if (url?.origin !== 'https://www.youtube.com' || url.pathname !== '/api/timedtext') {
    return { kind: 'unknown' }
  }

  const params = url.searchParams
  if (params.has('tlang')) {
    return params.get('tlang') ? { kind: 'translated' } : { kind: 'unknown' }
  }
  if (params.get('kind') !== 'asr') {
    return { kind: 'unknown' }
  }

  return { kind: 'original', language: params.get('lang') || null }
}
