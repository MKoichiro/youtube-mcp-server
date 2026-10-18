/**
 * 原因の連鎖を，名前・コード・値の種類だけのログ用データへ変換する．
 *
 * @remarks
 * `Error` は `name` と文字列・数値の `code` を取り出し，自身の `cause` プロパティだけを辿る．
 * 対象外の型の `code` や未指定の `cause` は `undefined` とし，JSON 化したときに省略する．
 * `Error` 以外は `valueType` に `typeof` の結果を入れ，`null` だけは文字列の `null` として区別する．
 * 同じ `Error` を再訪した場合は，`circular: true` を返してその連鎖を打ち切る．
 * 元の値は変更せず，原因の `message`・`stack`・その他の追加属性も読み取らない．
 *
 * @param cause - 要約する原因．`Error`，`null`，`undefined` など任意の値を受け付ける．
 * @returns 原因の名前・コード・次の原因，値の種類，または循環を表すオブジェクト．
 * @throws 原因オブジェクトのプロパティ参照で発生した例外をそのまま伝える．
 */
export const summarizeCause = (cause: unknown): Record<string, unknown> => {
  const seen = new Set<Error>()

  /**
   * 訪問済みの例外を共有しながら，一段分の原因とその先の連鎖を要約する．
   *
   * @param value - 現在処理する原因．
   * @returns 現在の原因の要約．非 `Error` または訪問済みの `Error` では再帰を終える．
   */
  const visit = (value: unknown): Record<string, unknown> => {
    if (!(value instanceof Error)) {
      return { valueType: value === null ? 'null' : typeof value }
    }
    if (seen.has(value)) {
      return { circular: true }
    }
    seen.add(value)

    const code: unknown = 'code' in value ? value.code : undefined
    return {
      name: value.name,
      code: typeof code === 'string' || typeof code === 'number' ? code : undefined,
      cause: Object.hasOwn(value, 'cause') ? visit(value.cause) : undefined,
    }
  }

  return visit(cause)
}
