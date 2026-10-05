// JavaScriptに共通する，ESLint公式の推奨ルール．
import js from '@eslint/js';
// Flat Configを組み立てる公式ヘルパーと，全体の除外設定用ヘルパー．
import { defineConfig, globalIgnores } from 'eslint/config';
// Prettierと競合する，ESLintの整形系ルールを無効にする設定．
import eslintConfigPrettier from 'eslint-config-prettier/flat';
// processやBufferなど，Node.jsが提供するグローバル変数の一覧．
import globals from 'globals';
// TypeScriptを解析し，型情報を使って検査するためのルール群．
import tseslint from 'typescript-eslint';

export default defineConfig(
  // 生成物とGitフックの内部ファイルは検査しない．
  // node_modulesと.gitはESLintの既定でも除外される．
  globalIgnores(['dist/**', 'coverage/**', '.vitest/**', '.husky/**']),
  {
    // このファイルやPrettierの設定など，JavaScript形式の設定ファイルが対象．
    files: ['**/*.{js,mjs,cjs}'],
    extends: [js.configs.recommended],
    languageOptions: {
      // Node.jsで提供される変数を，未定義変数として報告しない．
      globals: globals.node,
    },
  },
  {
    // アプリの実装とテストなど，TypeScriptファイルが対象．
    files: ['src/**/*.ts'],
    extends: [
      js.configs.recommended,
      // 型情報を利用し，処理されていないPromiseなども検出する推奨ルール．
      tseslint.configs.recommendedTypeChecked,
    ],
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        // 対象ファイルのtsconfig.jsonを基に，TypeScriptの型情報を取得する．
        projectService: true,
        // コマンドの起動場所に左右されないよう，この設定ファイルの場所を基準にする．
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  // 後ろの設定が優先されるため，整形ルールの競合解消は最後に置く．
  // Prettier自体を実行する設定ではない．実行はnpm scriptsから別に行う．
  eslintConfigPrettier,
);
