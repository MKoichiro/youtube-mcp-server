/** Classification inferred from a format URL in the automatic captions list. */
export type AutomaticCaptionSource =
  | { readonly kind: 'original'; readonly language: string | null }
  | { readonly kind: 'translated' }
  | { readonly kind: 'unknown' }

/**
 * Inspects one format URL from yt-dlp's automatic_captions list.
 *
 * @remarks
 * In YouTube timedtext URLs, tlang gives the translation target and kind=asr denotes speech recognition.
 * The original language comes from lang, independently of list tags such as en-orig.
 *
 * @param formatUrl - The format's url field, which may be omitted or null.
 * @returns An original track's language (null if unknown), translated for machine translation, or unknown if inconclusive.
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
