/**
 * ログの JSON 内にある文字列値から，指定された秘密値を伏せる．
 *
 * @remarks
 * JSON を解析してから置換するため，引用符やバックスラッシュも扱える．
 * プロパティ名や文字列以外の値は置換しない．
 * 元のエラーや params のオブジェクトは変更しない．
 * 変換時の例外は呼び出し元へ伝える．
 *
 * @param line - Pino が生成した，ログ一件分の JSON 文字列．
 * @param redactValues - 空文字列を除外済みの秘密値一覧．
 * @returns 伏字化した JSON に改行を一つ付けた文字列．
 * 秘密値一覧が空なら，入力をそのまま返す．
 */
export const redactLogLine = (line: string, redactValues: readonly string[]): string => {
  if (redactValues.length === 0) {
    return line
  }

  return (
    JSON.stringify(JSON.parse(line), (_key, value: unknown) =>
      typeof value === 'string'
        ? redactValues.reduce((text, secret) => text.replaceAll(secret, '[Redacted]'), value)
        : value,
    ) + '\n'
  )
}
