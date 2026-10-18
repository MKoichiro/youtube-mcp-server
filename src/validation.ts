import { fromZodError, type ZodError } from 'zod-validation-error'

/**
 * 検証エラーの位置を，表示用のパス文字列へ変換する．
 *
 * @remarks
 * 各要素を String で文字列化し，ドットで連結する．
 * 数値の配列番号も `0.width` のように表し，角括弧形式には変換しない．
 * 親パスが指定されていれば，その後ろへ相対パスを連結する．
 *
 * 空のパスは検証対象全体を意味するため，親パス自体を返す．
 * 親パスも未指定なら，ルートを表す `$` を返す．
 * 親パスに空文字列を明示した場合，空のパスに対しては空文字列を返す．
 *
 * キーに含まれるドットなどはエスケープしない．
 * 表示用の表記であり，元データをたどる JSONPath としては扱わない．
 * 入力されたパス配列は変更しない．
 *
 * @param path - 検証対象からの相対位置．空配列は検証対象全体を示す．
 * @param parentPath - 表示上の親パス．省略時は親パスを付けない．
 * @returns 親パスと相対位置を組み合わせた表示用の文字列．
 *
 * @example
 * ```ts
 * pathFormatter([])
 * // => '$'
 *
 * pathFormatter([], '$.thumbnails')
 * // => '$.thumbnails'
 *
 * pathFormatter([0, 'width'])
 * // => '0.width'
 *
 * pathFormatter([0, 'width'], '$.thumbnails')
 * // => '$.thumbnails.0.width'
 * ```
 */
export const pathFormatter = (path: readonly PropertyKey[], parentPath?: string): string => {
  if (path.length === 0) {
    return parentPath ?? '$'
  }

  return (parentPath ? `${parentPath}.` : '') + path.map(String).join('.')
}

/**
 * Zod の検証エラーから，表示用のパスと個別の説明を持つ詳細一覧を作る．
 *
 * @remarks
 * fromZodError で得た details の全要素を，元の順序で変換する．
 * 同じパスに複数の問題がある場合も，それぞれを別の要素として保持する．
 *
 * 説明には各 issue.message を使い，validationError.message のサマリは使わない．
 * そのため，サマリ用の接頭辞・パス表示などを設定する独自ラッパーは不要である．
 * 入力の検証エラーは変更せず，新しい配列と各要素のオブジェクトを生成する．
 *
 * この関数は YouTube 固有のパスやエラー分類を持たない．
 * parseVideoInfo が，検証した段階に対応する親パスを指定する．
 *
 * @param error - safeParse の失敗結果が持つ Zod の検証エラー．
 * @param parentPath - 各問題の表示用パスへ付ける，共通の親パス．
 * @returns 各問題の位置を表す path と，説明を表す message の配列．
 */
export const buildDetails = (
  error: ZodError,
  parentPath?: string,
): { path: string; message: string }[] => {
  const validationError = fromZodError(error)

  return validationError.details.map(({ path, message }) => ({
    path: pathFormatter(path, parentPath),
    message,
  }))
}
