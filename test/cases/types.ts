/** 実行される一つのテストについて，名称・条件・期待する振る舞いを記述する． */
export interface CaseDescription {
  /** 分類・対象・検証項目を表す固定の識別子．表示順や文章からは生成しない． */
  readonly id: string
  /** Vitest の表示名と一覧表で共用する英語の名称． */
  readonly title: string
  /** 入力や前提条件の説明．実行用の値そのものはテストファイルに置く． */
  readonly condition: string
  /** 成功とみなす振る舞いの説明．assertion が比較する期待値とは区別する． */
  readonly expectedResult: string
}

/** 共通の検証項目に属する一つのパターンの説明． */
export interface CasePattern {
  /** パターンを識別する短い英語の表示名． */
  readonly label: string
  /** 検証項目の共通条件に追加する，このパターン固有の条件． */
  readonly condition: string
  /** パターンごとに期待する振る舞いが異なる場合だけ，共通の説明を上書きする． */
  readonly expectedResult?: string
}

/** 同じ検証処理に複数の実行データを渡すための説明定義． */
export interface CaseGroup extends CaseDescription {
  /** キーは実行データとの対応付けにも使う固定名．配列の位置では対応付けない． */
  readonly patterns: Readonly<Record<string, CasePattern>>
}

/** 検証項目を整理する階層．入れ子の describe.each の対象別定義も保持できる． */
export interface CaseTree {
  readonly [key: string]: CaseDescription | CaseGroup | CaseTree
}

/** 一つのテストファイルに対応する説明定義． */
export interface CaseSuite {
  /** リポジトリルートからの相対パス．一覧から検証処理を探すために使う． */
  readonly testFile: string
  readonly cases: CaseTree
}

/** 単体・結合・E2E の各分類で公開する定義の形． */
export type CaseCatalog = Readonly<Record<string, CaseSuite>>

/** 一覧表へ渡せる一つの展開済みケース．実行用の値や Vitest には依存しない． */
export interface ListedCase extends CaseDescription {
  readonly testFile: string
}
