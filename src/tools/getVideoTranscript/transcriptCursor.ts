/**
 * ページ生成を開始する，ページ分割前の字幕内の位置．
 *
 * @remarks
 * 数値の範囲と書記素の境界は，カーソルの復元後に保存結果と照合する．
 * この型だけでは値の妥当性を保証しない．
 */
export type TranscriptPosition = {
  /** 元の segments 配列の添字．0 始まりの非負の安全な整数． */
  readonly segmentIndex: number
  /** 整形済みの元の text 内の UTF-16 オフセット．書記素の先頭を指す非負の安全な整数． */
  readonly textOffset: number
}

/**
 * カーソルの文字列化前，または形式検証後の内容．
 *
 * @remarks
 * キーはすべて必須．JSON を base64url にした形式を使い，クライアントには文字列として渡す．
 * 内容は暗号化・署名せず，保存結果と再開位置は続きの取得時に検証する．
 */
export type TranscriptCursorPayload = {
  /** カーソル形式の版． */
  readonly version: 1
  /** 保存した取得結果ごとに randomUUID で発行する UUID v4．動画 ID とは異なる． */
  readonly transcriptId: string
  /** 次に返す字幕の開始位置． */
  readonly position: TranscriptPosition
}
