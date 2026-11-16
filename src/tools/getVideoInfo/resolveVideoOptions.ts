import type { VideoGlobalOptions, VideoLocalOptions } from './schema/inputSchema.ts'
import { GET_VIDEO_INFO_DEFAULTS } from './schema/inputSchema.ts'

/** 動画 1 件に適用する，省略値を解決済みの説明文とタグの設定． */
export type ResolvedVideoOptions = {
  /** 説明文の文字数上限．0 は省略，-1 は全文，正数は指定文字数までの返却を表す． */
  readonly descriptionMaxChars: number
  /** タグを公開結果に含める場合に true． */
  readonly tags: boolean
}

/**
 * 個別設定と共通設定から，一つの入力の説明文とタグの有効設定を確定する．
 *
 * @remarks
 * 項目ごとに，個別設定，共通設定，既定値の順で解決する．
 * 既定値は GET_VIDEO_INFO_DEFAULTS の値を使う．
 * 明示された 0・-1・false は指定値として採用し，undefined の場合だけ次の設定へ進む．
 * 入力は getVideoInfoInputSchema による検証後の値を受け取り，再検証しない．
 * 入力を変更せず，新しい設定オブジェクトを返す．通信・ログ出力は行わない．
 *
 * language は API 要求全体の設定なので扱わない．
 *
 * @param localOptions - 検証済みの個別設定．省略は個別指定なしを表す．
 * @param globalOptions - 検証済みの共通設定．省略は共通指定なしを表す．
 * @returns descriptionMaxChars と tags がともに確定した設定．
 */
export const resolveVideoOptions = (
  localOptions?: VideoLocalOptions,
  globalOptions?: VideoGlobalOptions,
): ResolvedVideoOptions => ({
  descriptionMaxChars:
    localOptions?.descriptionMaxChars ??
    globalOptions?.descriptionMaxChars ??
    GET_VIDEO_INFO_DEFAULTS.DEFAULT_DESCRIPTION_MAX_CHARS,
  tags: localOptions?.tags ?? globalOptions?.tags ?? GET_VIDEO_INFO_DEFAULTS.TAGS,
})
