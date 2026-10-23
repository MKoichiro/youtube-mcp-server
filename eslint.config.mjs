// JavaScript に共通する，ESLint 公式の推奨ルール．
import js from '@eslint/js'
// Flat Config を組み立てる公式ヘルパーと，全体の除外設定用ヘルパー．
import { defineConfig, globalIgnores } from 'eslint/config'
// Prettier と競合する，ESLint の整形系ルールを無効にする設定．
import eslintConfigPrettier from 'eslint-config-prettier/flat'
// import のグループ分けと並び順を検査・自動修正するプラグイン．
import simpleImportSort from 'eslint-plugin-simple-import-sort'
// TSDoc 形式のドキュメントコメントを検査するプラグイン．
import tsdoc from 'eslint-plugin-tsdoc'
// process や Buffer など，Node.js が提供するグローバル変数の一覧．
import globals from 'globals'
// TypeScript を解析し，型情報を使って検査するためのルール群．
import tseslint from 'typescript-eslint'

const parentImportRestriction = {
  regex: '^\\.\\./',
  message: 'Use #src, #lib, #test, or #scripts instead of parent-relative imports.',
}
const mockCall =
  'CallExpression[callee.object.name=/^(vi|vitest)$/][callee.property.name=/^(mock|doMock|unmock|doUnmock|importActual|importMock)$/]'

// 静的参照と動的参照へ，同じ禁止先と説明を適用する．
const createImportRestrictionRules = (restrictions) => ({
  // 静的 import・型 import・再 export を検査する．
  'no-restricted-imports': ['error', { patterns: restrictions }],
  // 動的 import・import 型式・Vitest のモック参照を検査する．
  'no-restricted-syntax': [
    'error',
    ...restrictions.flatMap(({ regex, message }) => {
      // セレクター内の正規表現では，/ を Unicode エスケープで表す．
      const specifier = `/${regex.replaceAll('/', '\\u002F')}/`
      return [
        `ImportExpression[source.value=${specifier}]`,
        `ImportExpression[source.type="TemplateLiteral"][source.quasis.0.value.cooked=${specifier}]`,
        `TSImportType[source.value=${specifier}]`,
        `${mockCall}[arguments.0.value=${specifier}]`,
        `${mockCall}[arguments.0.type="TemplateLiteral"][arguments.0.quasis.0.value.cooked=${specifier}]`,
      ].map((selector) => ({ selector, message }))
    }),
  ],
})

export default defineConfig(
  // 生成物と Git フックの内部ファイルは検査しない．
  // node_modules と .git は ESLint の既定でも除外される．
  globalIgnores(['dist/**', 'docs/api/**', 'coverage/**', '.vitest/**', '.husky/**']),
  {
    // このファイルや Prettier の設定など，JavaScript 形式の設定ファイルが対象．
    files: ['**/*.{js,mjs,cjs}'],
    extends: [js.configs.recommended],
    languageOptions: {
      // Node.js で提供される変数を，未定義変数として報告しない．
      globals: globals.node,
    },
  },
  {
    // 基盤・アプリ・テスト・開発用スクリプトの TypeScript ファイルが対象．
    files: ['lib/**/*.ts', 'src/**/*.ts', 'test/**/*.ts', 'scripts/**/*.ts'],
    extends: [
      js.configs.recommended,
      // 型情報を利用し，処理されていない Promise なども検出する推奨ルール．
      tseslint.configs.recommendedTypeChecked,
    ],
    plugins: {
      tsdoc,
    },
    rules: {
      // ドキュメントコメントの TSDoc 構文違反をエラーにする．
      'tsdoc/syntax': 'error',
    },
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        // 対象ファイルの tsconfig.json を基に，TypeScript の型情報を取得する．
        projectService: true,
        // コマンドの起動場所に左右されないよう，この設定ファイルの場所を基準にする．
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  // 共有設定に含まれる，Prettier と競合する整形ルールを無効にする．
  // Prettier 自体を実行する設定ではない．実行は npm scripts から別に行う．
  eslintConfigPrettier,
  {
    // 上で定義した JavaScript・TypeScript の検査対象へ共通の規約を適用する．
    files: ['**/*.{js,mjs,cjs}', 'lib/**/*.ts', 'src/**/*.ts', 'test/**/*.ts', 'scripts/**/*.ts'],
    plugins: {
      'simple-import-sort': simpleImportSort,
    },
    rules: {
      // 標準のグループ順で import を並べ替える．空白や改行の整形は Prettier が担当する．
      'simple-import-sort/imports': 'error',
      ...createImportRestrictionRules([parentImportRestriction]),
      // eslintConfigPrettier が無効にするため，併用可能な all を後から明示する．
      // if・else・ループの本体に波括弧を必須とする．三項演算子は対象外．
      curly: ['error', 'all'],
    },
  },
  {
    // 汎用基盤から，アプリ・テスト・開発用スクリプトへ依存させない．
    files: ['lib/**/*.ts'],
    rules: createImportRestrictionRules([
      parentImportRestriction,
      {
        regex: '^#(?:src|test|scripts)/',
        message: 'lib must not depend on src, test, or scripts.',
      },
    ]),
  },
  {
    // アプリから，テスト・開発用スクリプトへ依存させない．
    files: ['src/**/*.ts'],
    rules: createImportRestrictionRules([
      parentImportRestriction,
      {
        regex: '^#(?:test|scripts)/',
        message: 'src must not depend on test or scripts.',
      },
    ]),
  },
)
