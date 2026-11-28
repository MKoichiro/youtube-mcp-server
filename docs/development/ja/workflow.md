# 開発手順

[English](../workflow.md)

この文書は，リポジトリを変更する開発者向けに，テスト・開発コマンド・コードの規約・コミット時の検査を説明します．
導入と起動の手順は [README](../../../README.ja.md) を参照してください．
ファイルパスはリポジトリルートからの相対パスです．

## テスト

単体・結合・E2E テストを実行します．

```bash
npm test
```

| 種類 | 配置                | 確認する範囲                                                                     |
| ---- | ------------------- | -------------------------------------------------------------------------------- |
| 単体 | `test/unit/`        | 各関数の正常系・異常系                                                           |
| 結合 | `test/integration/` | Tool と SDK の連携，共通生成・終了管理，HTTP の受付・拒否・切断                  |
| E2E  | `test/e2e/`         | 別プロセスの起動，stdio・HTTP 接続，Tool の公開・実行，CLI・設定エラー，終了処理 |

自動テストでは YouTube API の応答をテスト用データへ置き換えます．
E2E の通常起動・設定エラーの試験では，ビルド済みの `dist/src/index.js` を起動します．
動画情報を取得する試験では，試験用の起動ファイルからビルド済みの `runApplication` を呼び，
ローカル HTTP サーバーへ接続する SDK クライアントの生成関数を渡します．
同じ起動・終了処理を通して，MCP の要求・応答，接続終了，シグナル受信時の終了を確認します．
実際の YouTube API との疎通は，Inspector による確認で補います．

E2E だけを実行する場合は `npm run test:e2e`，単体・結合テストを変更監視付きで実行する場合は `npm run test:watch` を使います．
`npm test` と `npm run test:e2e` は，テスト前にサーバーをビルドします．
`vitest.config.mjs` の `include` で，実行対象を `test/**/*.test.ts` に限定しています．
TypeDoc が `docs/api/` へコピーしたテストファイルは，実行対象に含めません．

ケースの説明定義，登録済みテストとの照合，一覧の生成方法は [テストとケース管理](./testing.md) を参照してください．

## 開発コマンド

実装の変更には [構成と内部 API](./architecture.md)，テストの追加・変更には [テストとケース管理](./testing.md) を参照してください．
依存パッケージの役割と利用箇所は，[依存パッケージ一覧](./dependencies.md) を参照してください．
依存の追加・削除・用途変更時には，一覧も更新してください．

| コマンド                    | 用途                                                                       |
| --------------------------- | -------------------------------------------------------------------------- |
| `npm run dev`               | stdio の TypeScript を変更監視付きで実行．終了は `Ctrl+C`                  |
| `npm run dev:http`          | HTTP の TypeScript を変更監視付きで実行．終了は `Ctrl+C`                   |
| `npm run typecheck`         | JavaScript を生成せず型チェック                                            |
| `npm run lint`              | ESLint の検査                                                              |
| `npm run lint:fix`          | ESLint で自動修正できる問題を修正                                          |
| `npm run format`            | Prettier で整形                                                            |
| `npm run format:check`      | 整形済みか確認                                                             |
| `npm run format:diff`       | 整形した場合の差分を，ファイルを変更せず表示                               |
| `npm run spellcheck`        | 共有設定に基づいて綴りを検査                                               |
| `npm test`                  | ビルド後，単体・結合・E2E テストを実行                                     |
| `npm run test:e2e`          | ビルド後，E2E テストのみ実行                                               |
| `npm run test:watch`        | 単体・結合テストを変更監視付きで実行                                       |
| `npm run test:cases:check`  | ケース定義と登録済みテストの ID・ファイル配置を照合                        |
| `npm run test:cases:export` | ケースの説明一覧を Markdown・CSV で生成                                    |
| `npm run clean`             | `dist` を削除                                                              |
| `npm run build`             | 古い `dist` を削除し，実行用 JavaScript を生成                             |
| `npm start`                 | ビルド済みサーバーを stdio で起動                                          |
| `npm run start:http`        | ビルド済みサーバーを HTTP で起動                                           |
| `npm run inspect`           | ビルド後，MCP Inspector を起動                                             |
| `npm run check`             | 型・lint・整形・綴り・ビルド・全テスト・ケース照合・API ドキュメントを検査 |
| `npm run docs:build`        | TypeDoc で API ドキュメントを生成・検証                                    |
| `npm run deps:graph`        | `src` の依存を Mermaid の全体図とディレクトリ別の図で出力                  |

`npm run format:diff` は，[差分表示スクリプト](../../../scripts/format-diff.sh)を Bash で実行します．
差分の有無にかかわらず正常終了し，整形処理や差分表示の実行エラーでは非ゼロで終了します．

`npm run docs:build` の生成先は `docs/api/` です．
生成後，`docs/api/index.html` をブラウザーで開いて確認できます．
生成物は Git の管理対象外です．
TypeDoc の警告も失敗として扱います．

開発資料は `docs/development/` に英語版を置き，`docs/development/ja/` に同じファイル名の日本語版を置きます．
説明しているコマンド，適用条件，動作が変わったときは，同じ PR で両方の原稿を更新します．
生成した HTML で，資料間のリンクと他方の言語版へのリンクを確認してください．

`npm run deps:graph` は，`src/` 内のモジュール間の依存を解析し，Mermaid の図を `.cache/dep-graph/` に生成します．
図の矢印は，参照するモジュールから参照先へ向かいます．
対象は JavaScript への変換後に残る依存で，`import type` など型だけの参照と，`src/errors/`・`src/result/`・`src/logging/` 配下は除外します．

| 出力先                                  | 表示する範囲                                                               |
| --------------------------------------- | -------------------------------------------------------------------------- |
| `all.mmd`                               | 解析対象全体                                                               |
| `by-directory/<ソースディレクトリ>.mmd` | 指定のディレクトリ直下のモジュールを強調し，その直接の参照元と参照先も表示 |

分割図は，解析対象のファイルを直接置く各ディレクトリについて自動で生成します．
例えば，字幕取得ツールの実装を見るには `by-directory/src/tools/getVideoTranscript.mmd` を開きます．
`src/` 直下のファイルを見るには `by-directory/src.mmd` を開きます．
`by-directory/` は分割図の生成専用で，再実行時に現在のソース構成に対応しない `.mmd` を削除します．
生成物は Git の管理対象外です．

## コードの規約と整形

ESLint と Prettier は，次のように役割を分けています．

| 要件                                                | 担当                                                      |
| --------------------------------------------------- | --------------------------------------------------------- |
| import のグループ分けと並べ替え                     | ESLint の `simple-import-sort/imports`                    |
| `../` で始まるモジュール参照を禁止                  | ESLint の `no-restricted-imports`・`no-restricted-syntax` |
| 基盤・アプリの依存方向を制限                        | ESLint の `no-restricted-imports`・`no-restricted-syntax` |
| if・else・ループの波括弧を必須にする                | ESLint の `curly: ['error', 'all']`                       |
| 連続する空行を1行にまとめ，ブロック内の改行を整える | Prettier                                                  |

import はプラグインの標準設定を使用し，副作用だけの import，`node:`，外部パッケージ，
`#src` などの内部エイリアス，相対パスの順にグループ分けします．
副作用だけの import 同士の順番は維持します．三項演算子は許可します．
import を並べ替える別の ESLint ルールや Prettier プラグインは重ねて有効にしません．

親ディレクトリをたどる import は，次のエイリアスで書きます．
エイリアスは `package.json` の `imports` で定義し，参照名の末尾には拡張子を付けません．

| エイリアス   | 対象                           | 例                                           |
| ------------ | ------------------------------ | -------------------------------------------- |
| `#src/*`     | アプリの実装                   | `#src/tools/getVideoInfo/handleGetVideoInfo` |
| `#lib/*`     | 共通基盤                       | `#lib/logger/index`                          |
| `#test/*`    | テスト・ケース定義・テスト補助 | `#test/cases/helpers`                        |
| `#scripts/*` | 開発用スクリプト               | `#scripts/test-cases/check`                  |

同じディレクトリと子ディレクトリへの `./` で始まる参照は，`.ts` 拡張子を付けて使用できます．
`../` で始まる import・再 export・型の参照と，動的な `import()` や `vi.mock` などへ直接指定する参照先は ESLint で禁止します．
`new URL('../../dist/src/index.js', import.meta.url)` など，ファイル位置を指定するパスはこの禁止の対象外です．

ディレクトリの責務を保つため，`lib/` から `#src/*`・`#test/*`・`#scripts/*` への参照も禁止します．
`src/` からは `#test/*`・`#scripts/*` への参照を禁止します．
静的な import・再 export・型の参照に加え，動的 import とモックの直接指定にも同じ規則を適用します．
変数へ入れた参照先や，実行時に組み立てる文字列の値までは追跡しません．

`#src`・`#lib` は開発時にソース，本番実行時に `dist/` 内の JavaScript を読み込みます．
`#test`・`#scripts` は常に TypeScript のソースを指します．
各コマンドの解決条件と配置上の注意は，[構成と内部 API](./architecture.md#import-と実行時の解決) を参照してください．

`eslint-config-prettier` で共有設定の整形ルールを無効にした後，
Prettier と併用できる `curly` の `all` を明示的に有効にします．
`eslint-config-prettier` 自体は整形を実行しません．

手動で修正する場合は，`npm run lint:fix` の後に `npm run format` を実行します．
検査では `npm run lint` と `npm run format:check` の両方を使います．
コミット前フックと `npm run check` にも，この役割分担を組み込んでいます．

### TSDoc の記述規約

スキーマ，関数，メソッドを追加・変更するときは，公開・非公開を問わず，定義と同じ変更で TSDoc を整えます．

- 各スキーマ定義には `@example` を付け，そのスキーマの検証を通る値を示します．
  入力スキーマには受け付ける値，出力スキーマには返す値を載せます．
  初回と続きなど，使い方によって必須項目が変わる場合は，それぞれの形を例示します．
- 関数・メソッドには，引数ごとに `@param 引数名 - 説明` を書きます．
  引数名は定義と一致させ，値の用途と，省略できる場合の動作を説明します．
  引数のない関数では `@param` を省略します．
- 関数・メソッドの `@returns` には，呼び出した側が受け取る値の意味を書きます．
  `null`・`undefined`・失敗結果を返す場合はその条件を，非同期関数では `Promise` が解決したときの値を示します．
  `void` は値を返さないこと，`Promise<void>` は何が終わると解決するかを記します．

たとえば `getVideoInfoInputSchema` の `@example` には，動画 1 件の入力 `{"videos":[{"video":"dQw4w9WgXcQ"}]}` を示せます．
レビューでは例を実際のスキーマで検証し，`@param` と `@returns` を関数の定義・実装と照合します．
`npm run lint` の `tsdoc/syntax` は TSDoc の構文を検査します．タグの有無と説明内容はレビューで確認します．

## 綴り検査

CSpell の共有設定は `cspell.jsonc` です．
`lib/`・`src/`・`test/`・`scripts/`，README，手書き文書，共有設定を検査します．
依存パッケージ，生成物，キャッシュ，ローカル専用資料は対象外です．

`npm run spellcheck` は共有設定を明示して実行し，個人用の追加設定を自動探索しません．
CSpell は英単語や識別子の綴りを検査するためのもので，日本語の文章校正は行いません．

指摘された誤字は修正してください．
正当な製品名・技術用語を許可する場合は，`cspell.jsonc` の `words` へ追加します．
テストで意図的に使用する不正な文字列は，共通辞書へ登録せず，
理由をコメントに記し，必要な入力行だけを検査対象から外します．

## コミットと CI

コミット直前に，ステージ済みのコードへ ESLint，Prettier，CSpell の順で処理を実行します．
Markdown・JSON・YAML などには Prettier と CSpell を実行します．
TOML・シェルスクリプト・Git フックには CSpell を実行します．
CSpell の検査範囲と除外規則は，全体検査と同じ共有設定で決まります．

`main` への push と `main` 向け Pull Request では，GitHub Actions が `npm ci` と `npm run check` を実行します．
コミット前フックは変更ファイルを対象とするため，コミット前にも `npm run check` で全体を確認してください．

依存の更新は [Dependabot の設定](../../../.github/dependabot.yml) に従い，週 1 回 Pull Request を作成します．
MCP SDK の各パッケージ（`@modelcontextprotocol/*`）は peer 依存で版をそろえる必要があるため，開発用を含めて 1 件にまとめます．
それ以外の開発用の依存も 1 件にまとめ，本番用の依存と actions は個別に作成します．
`@types/node` の 25 以上は，対応する最も古い Node.js 24 に型定義を合わせるため，更新の対象から外します．
`typescript` の 7 以上は，TypeDoc と typescript-eslint が対応するまで更新の対象から外します．
