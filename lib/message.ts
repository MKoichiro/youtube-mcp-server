/**
 * メッセージへ埋め込む名前付きの値．項目名と値の型は用途ごとに指定する．
 *
 * @remarks
 * `Readonly` は TypeScript 上で項目への代入を制限するもので，値の凍結や複製は行わない．
 * 項目の必須性や値の型は検証しない．メッセージに使わない項目も保持できる．
 * メッセージの補間対象となる名前と値の変換方法は，`formatMessage` の規則に従う．
 */
export type MessageParams = Readonly<Record<string, unknown>>

/**
 * テンプレート内の名前付き変数を，`params` の値の文字列表現へ置換する．
 *
 * @remarks
 * 変数は `{name}` の形式とし，名前の先頭には ASCII 英字またはアンダースコア，
 * 2 文字目以降には ASCII 英数字またはアンダースコアを使用できる．
 * `params` 自身が持つプロパティだけを参照し，継承したプロパティは参照しない．
 * 該当するプロパティがなければ，変数はそのまま残す．
 * 値には `String` を適用するため，`null` と `undefined` もそれぞれの文字列になる．
 * 同じ変数の出現箇所はすべて置換するが，置換結果を再びテンプレートとして展開しない．
 * `params` の変更や秘密情報の除去は行わないため，公開可能な値を渡す．
 *
 * @param template - 置換対象の変数を含む文字列．
 * @param params - 変数名に対応する値．省略時は空のオブジェクト．
 * @returns 指定された変数を置換した文字列．
 * @throws プロパティの取得や `String` による文字列化で発生した例外をそのまま伝える．
 *
 * @example
 * ```ts
 * formatMessage('HTTP {status}: {detail}', { status: 403 }) // => 'HTTP 403: {detail}'
 * ```
 */
export const formatMessage = (template: string, params: MessageParams = {}): string =>
  template.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (placeholder, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : placeholder,
  )
