import type {
  CaseCatalog,
  CaseDescription,
  CaseGroup,
  CasePattern,
  CaseTree,
  ListedCase,
} from './types.ts'

/** 固定 ID と名称を組み合わせ，実行結果から説明定義を特定できる表示名を返す． */
export const caseTitle = (definition: CaseDescription): string =>
  `[${definition.id}] ${definition.title}`

// 共通の条件・期待結果をパターンへ展開する．
// ID には説明文や配列の添字を使わず，定義側の固定キーを使う．
const describePattern = (group: CaseGroup, key: string, pattern: CasePattern): CaseDescription => ({
  id: `${group.id}.${key}`,
  title: `${group.title}: ${pattern.label}`,
  condition: `${group.condition} ${pattern.condition}`,
  expectedResult: pattern.expectedResult ?? group.expectedResult,
})

/**
 * 説明定義とテスト内の実行データを，パターンのキーで対応付ける．
 *
 * @remarks
 * 入力オブジェクトの並び順には依存せず，説明定義の順序で返す．
 * 欠落・余分なキーは型チェックと実行時の両方で検出する．
 * データのコピーや補正はせず，元の値・参照を data に保持する．
 *
 * @param group - 共通の説明と名前付きパターン．
 * @param data - 各パターンに対応する入力・期待値など．
 * @returns Vitest の it.each に渡す表示名・説明・実行データの配列．
 * @throws パターンと実行データのキーが一致しない場合．
 */
export const caseRows = <
  Group extends CaseGroup,
  Data extends Record<keyof Group['patterns'], unknown>,
>(
  group: Group,
  data: Data & Record<Exclude<keyof Data, keyof Group['patterns']>, never>,
): { name: string; definition: CaseDescription; data: Data[keyof Data] }[] => {
  const patternKeys = Object.keys(group.patterns)
  const dataKeys = Object.keys(data)
  const missing = patternKeys.filter((key) => !Object.hasOwn(data, key))
  const extra = dataKeys.filter((key) => !Object.hasOwn(group.patterns, key))

  if (missing.length > 0 || extra.length > 0) {
    throw new Error(
      `Case data keys do not match ${group.id}: missing [${missing.join(', ')}]; extra [${extra.join(', ')}]`,
    )
  }

  return Object.entries(group.patterns).map(([key, pattern]) => {
    const definition = describePattern(group, key, pattern)
    return {
      name: caseTitle(definition),
      definition,
      // 上の検査で，列挙したパターンのキーが data 自身に存在することを確認済み．
      data: data[key as keyof Data],
    }
  })
}

const isDescription = (
  value: CaseDescription | CaseGroup | CaseTree,
): value is CaseDescription | CaseGroup => 'id' in value && typeof value.id === 'string'

/**
 * 分類別の定義を，実行されるテスト一つにつき一行の説明一覧へ展開する．
 *
 * @remarks
 * テストファイルや製品コードを読み込まず，mock や子プロセスも起動しない．
 * 通常のケースは一行，パターンを持つ検証項目はパターンごとに一行を返す．
 * 実行データは受け取らないため，具体的な入力値や期待値を収集する関数ではない．
 *
 * @param catalog - 単体・結合・E2E のいずれかの説明定義．
 * @returns 定義順に並べた，ID・名称・条件・期待結果の説明とテストファイルのパス．
 */
export const listCases = (catalog: CaseCatalog): ListedCase[] => {
  const result: ListedCase[] = []
  const visit = (tree: CaseTree, testFile: string): void => {
    for (const entry of Object.values(tree)) {
      if (!isDescription(entry)) {
        visit(entry, testFile)
      } else if ('patterns' in entry) {
        for (const [key, pattern] of Object.entries(entry.patterns)) {
          result.push({ ...describePattern(entry, key, pattern), testFile })
        }
      } else {
        result.push({ ...entry, testFile })
      }
    }
  }
  for (const suite of Object.values(catalog)) {
    visit(suite.cases, suite.testFile)
  }
  return result
}
