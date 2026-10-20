/** Vitest が登録したテストから，照合に必要な項目だけを取り出したもの． */
export interface CaseRegistration {
  readonly name: string
  /** リポジトリルートからの相対パス．区切り文字は / に揃える． */
  readonly testFile: string
}

type CaseDefinitions = {
  readonly id: string
  readonly testFile: string
}

/**
 * ケース定義と登録済みテストの ID・配置を照合し，不整合の説明を返す．
 *
 * @remarks
 * Vitest の起動やファイルの読み書きは行わない．
 * 両入力の testFile は，正規化済みのリポジトリ相対パスを受け取る．
 * ID のないテストも無視せず報告する．説明文や検証内容の一致は扱わない．
 *
 * @param definitions - listCases でパターンごとに展開した説明定義．
 * @param registrations - 登録済みテストの名前とファイルパス．
 * @returns 不整合の一覧．空配列なら一致している．
 */
export const checkCaseRegistrations = (
  definitions: readonly CaseDefinitions[],
  registrations: readonly CaseRegistration[],
): string[] => {
  const problems: string[] = []
  const expectedFiles = new Map<string, string>()
  const registeredFiles = new Map<string, string>()

  // Map の上書きで重複を隠さない．
  // このスクリプトだけで起動した場合も，説明定義の重複を検出する．
  for (const { id, testFile } of definitions) {
    if (expectedFiles.has(id)) {
      problems.push(`Duplicate definition ID: ${id}`)
    } else {
      expectedFiles.set(id, testFile)
    }
  }

  for (const { name, testFile } of registrations) {
    // name に埋め込まれた ID を抽出する．
    const id = /^\[([^\]\s]+)\] /u.exec(name)?.[1]
    if (id === undefined) {
      problems.push(`Missing case ID: ${testFile}: ${name}`)
      continue
    }

    const previousFile = registeredFiles.get(id)
    if (previousFile !== undefined) {
      problems.push(`Duplicate registered ID: ${id} (${previousFile}, ${testFile})`)
    } else {
      registeredFiles.set(id, testFile)
    }

    const expectedFile = expectedFiles.get(id)
    if (expectedFile === undefined) {
      problems.push(`Unknown case ID: ${id} (${testFile})`)
    } else if (expectedFile !== testFile) {
      problems.push(`Wrong test file: ${id}: expected ${expectedFile}, received ${testFile}`)
    }
  }

  // 定義に残っているのに，対応する it が登録されていないケースを検出する．
  for (const [id, testFile] of expectedFiles) {
    if (!registeredFiles.has(id)) {
      problems.push(`Missing registered test: ${id} (${testFile})`)
    }
  }

  return problems
}
