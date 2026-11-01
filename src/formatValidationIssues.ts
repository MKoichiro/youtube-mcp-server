import type { ZodError } from 'zod'

/**
 * 検証エラーの位置を，$ 起点の表示用パス文字列へ変換する．
 *
 * @remarks
 * 各要素を String で文字列化し，ドットで連結して $. の後ろへ付ける．
 * 数値の配列番号も `$.0.width` のように表し，角括弧形式には変換しない．
 * 空のパスは検証対象全体を意味するため，ルートを表す `$` を返す．
 *
 * キーに含まれるドットなどはエスケープしない．
 * 表示用の表記であり，元データをたどる JSONPath としては扱わない．
 * 入力されたパス配列は変更しない．
 *
 * @param path - 検証対象からの相対位置．空配列は検証対象全体を示す．
 * @returns 検証対象のルート $ を起点とする表示用の文字列．
 *
 * @example
 * ```ts
 * formatIssuePath([])
 * // => '$'
 *
 * formatIssuePath([0, 'width'])
 * // => '$.0.width'
 *
 * formatIssuePath(['items', 0, 'snippet'])
 * // => '$.items.0.snippet'
 * ```
 */
export const formatIssuePath = (path: readonly PropertyKey[]): string => {
  if (path.length === 0) {
    return '$'
  }

  return '$.' + path.map(String).join('.')
}

/**
 * Zod の検証エラーから，表示用のパスと個別の説明を持つ詳細一覧を作る．
 *
 * @remarks
 * ZodError の issues の全要素を，元の順序で変換する．
 * 同じパスに複数の問題がある場合も，それぞれを別の要素として保持する．
 *
 * 各 issue.path を $ 起点の表示用パスへ整形し，issue.message はそのまま使う．
 * 複数の問題をまとめた要約メッセージは生成しない．
 * 入力の検証エラーは変更せず，新しい配列と各要素のオブジェクトを生成する．
 *
 * この関数は YouTube 固有のパスやエラー分類を持たない．
 * parseVideosResponse が渡す検証エラーでは，$ は API 応答全体を表す．
 *
 * @param error - safeParse の失敗結果が持つ Zod の検証エラー．
 * @param basePath - 部分的に検証した値の位置．各問題の位置の前に付ける．省略時は検証対象全体を起点とする．
 * @returns 各問題の位置を表す path と，説明を表す message の配列．
 */
export const formatValidationIssues = (
  error: ZodError,
  basePath: readonly PropertyKey[] = [],
): { path: string; message: string }[] => {
  return error.issues.map(({ path, message }) => ({
    path: formatIssuePath([...basePath, ...path]),
    message,
  }))
}
