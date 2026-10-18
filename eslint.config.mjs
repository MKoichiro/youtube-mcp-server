// JavaScript に共通する，ESLint 公式の推奨ルール．
import js from '@eslint/js'
// Flat Config を組み立てる公式ヘルパーと，全体の除外設定用ヘルパー．
import { defineConfig, globalIgnores } from 'eslint/config'
// Prettier と競合する，ESLint の整形系ルールを無効にする設定．
import eslintConfigPrettier from 'eslint-config-prettier/flat'
// TSDoc 形式のドキュメントコメントを検査するプラグイン．
import tsdoc from 'eslint-plugin-tsdoc'
// process や Buffer など，Node.js が提供するグローバル変数の一覧．
import globals from 'globals'
// TypeScript を解析し，型情報を使って検査するためのルール群．
import tseslint from 'typescript-eslint'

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
  // 後ろの設定が優先されるため，整形ルールの競合解消は最後に置く．
  // Prettier 自体を実行する設定ではない．実行は npm scripts から別に行う．
  eslintConfigPrettier,
)
