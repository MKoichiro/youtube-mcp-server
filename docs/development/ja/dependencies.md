# 依存パッケージ一覧

[English](../dependencies.md)

この文書は，依存を追加・更新するときに，各パッケージの役割と本プロジェクトでの利用箇所を確認するための資料です．
対象は `package.json` の `dependencies` と `devDependencies` に記載された直接依存です．
他のパッケージを通じて間接的に導入されるだけのパッケージは，この一覧には含めません．

## 一覧の見方

実行時依存はサーバーの動作に，開発時依存はビルド・検査・テスト・文書生成などに使用します．
表では，パッケージ一般の役割と，本プロジェクトでの具体的な利用箇所・目的を分けています．
ファイルパスはリポジトリのルートからの相対パスです．

指定バージョンは `package.json`，インストール時に再現する依存関係は `package-lock.json` を参照してください．
番号を二重管理しないため，この表にはバージョンを転載しません．

関連コマンド欄の名前は，`package.json` の `scripts` に対応します．
例えば `typecheck` は `npm run typecheck`，`test` は `npm test` を意味します．
「コミット前」は Git のコミット前フックで実行される処理です．

## 実行時依存

`package.json` の `dependencies` に対応します．
関連コマンドは，サーバーを起動して各機能を利用する経路を示しています．

| パッケージ                     | 一般的な役割                                            | 本プロジェクトでの利用箇所・目的                                                                                                                                                                                                                                                                                                                                                                                                       | 関連コマンド                             |
| ------------------------------ | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `@google/genai`                | Gemini API の公式 SDK                                   | `src/gemini/createGeminiClient.ts` で，キー・送信先・API の版 `v1` を明示したクライアントを作る．`GEMINI_API_KEY` などの SDK の環境変数に依存せず，`GOOGLE_GENAI_DEBUG` は作成時に環境変数から取り除く                                                                                                                                                                                                                                 | `test`                                   |
| `@googleapis/youtube`          | YouTube Data API v3 の公式クライアント                  | `src/youtubeDataApi/createYoutubeClient.ts` で API キーを設定し，`src/youtubeDataApi/videoInfo/fetchVideos.ts` で動画情報を要求する．クエリーのエンコードと HTTP 通信は SDK に任せる．`src/auth/login/fetchLoginChannel.ts` では `channels.list(mine=true)` で認可されたチャンネルの ID と表示名を照合する（`test`）                                                                                                                   | `start`，`dev`，`start:http`，`dev:http` |
| `@modelcontextprotocol/server` | MCP サーバーの構築とプロトコル処理                      | `src/server/createMcpServer.ts` の生成，`src/transport/` の stdio・HTTP handler，`src/tools/getVideoInfo/registerGetVideoInfo.ts` の Tool 登録と入出力検証                                                                                                                                                                                                                                                                             | `start`，`dev`，`start:http`，`dev:http` |
| `@modelcontextprotocol/node`   | Node.js HTTP と MCP SDK の Web Request／Response の接続 | `src/transport/http.ts` の `toNodeHandler`，Host／Origin の検査．本文上限と切断 signal を SDK へ接続する                                                                                                                                                                                                                                                                                                                               | `start:http`，`dev:http`                 |
| `entities`                     | HTML 文字参照の復元                                     | `src/ytDlp/transcript/formatWebVttCueText.ts` で，字幕本文と話者名の文字参照を一度だけ復元する                                                                                                                                                                                                                                                                                                                                         | `test`                                   |
| `google-auth-library`          | Google OAuth 2.0 の認可クライアント                     | `src/auth/login/createGoogleLoginRequest.ts` で YouTube 読み取り用の同意 URL と PKCE 検証値を生成し，`src/auth/login/exchangeGoogleLoginCode.ts` で同じクライアントと検証値を使って認証コードを交換する．`src/auth/login/fetchLoginChannel.ts` はアクセストークンでチャンネルを照合する．`src/auth/tokenRefresh/refreshGoogleAccessToken.ts` はアクセストークンを更新し，応答にスコープがなければ Google に照会する                    | `test`                                   |
| `pino`                         | JSON 形式の構造化ログの出力                             | `lib/logger/loggerManager.ts` で，設定されたログを `stderr` へ非同期出力する．出力先と終了処理も同モジュールで管理する                                                                                                                                                                                                                                                                                                                 | `start`，`dev`，`start:http`，`dev:http` |
| `zod`                          | データの形式・検証規則の定義，検証・変換，型の導出      | `src/youtubeDataApi/videoInfo/videosResponseSchema.ts`・`src/youtubeDataApi/videoInfo/videoValueSchemas.ts` の API 応答の検証・変換，`src/tools/getVideoInfo/schema/inputSchema.ts`・`src/tools/getVideoInfo/schema/structuredContentSchema.ts` の入出力定義と型導出，`src/youtubeDataApi/mapYoutubeApiError.ts` の API エラー本文の解析，`src/logging/config.ts` のログ設定の検証，`src/formatValidationIssues.ts` の検証エラーの整形 | `start`，`dev`，`start:http`，`dev:http` |

API キーは `runApplication` が選択した方式の `readStdioConfig`・`readHttpConfig` を通して読み取ります．
検証と前後の空白除去後に，クライアント生成関数へ渡します．

再生リストの読み取りには，選択中のチャンネルのアクセストークンを使います．
`createActiveChannelClientProvider` が返す関数は，要求ごとに `google-auth-library` の `OAuth2Client` にそのトークンを設定します．
その認可を `@googleapis/youtube` の `youtube` に渡し，チャンネル ID と要求専用のクライアントを返します．
[一覧要求用のクライアント生成](../../../src/auth/channelAccess/createActiveChannelClientProvider.ts)

`@modelcontextprotocol/node` は内部で `hono` と `@hono/node-server` を使いますが，アプリはそれらを直接設定しません．
更新時は Node adapter の peer dependency と，使用中の server SDK の互換範囲も確認します．
SDK から受け取った応答の検証・変換とエラー分類は，`src/youtubeDataApi/` のアプリ処理が担当します．
`.env` の読み込みには Node.js の `--env-file` を使い，専用の npm パッケージは導入していません．

`@google/genai` は `google-auth-library` の 10 系に依存します．
そのため，直接依存の 11 系とは別に，10 系とそれが使う `gaxios`・`gcp-metadata` がもう 1 組入ります．
SDK は，キー・送信先・API の版を環境変数からも読み，`GOOGLE_GENAI_DEBUG` が有効ならキーを含む要求を標準出力に書きます．
`createGeminiClient` は，これらの値を作成時に明示し，`GOOGLE_GENAI_DEBUG` を環境変数から取り除きます．
この除去は，SDK がこの値を作成時ではなく最初の要求の時点で読むことに依存しています．
更新時は `test/integration/gemini/` のテストで，明示した値が環境変数より優先され，`GOOGLE_GENAI_DEBUG` を設定しても標準出力に何も書かれないことを確かめます．

## 開発時依存

`package.json` の `devDependencies` に対応します．

### TypeScript の実行・ビルドと MCP の確認

| パッケージ                        | 一般的な役割                                    | 本プロジェクトでの利用箇所・目的                                                                                                                                                                        | 関連コマンド                                   |
| --------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `typescript`                      | TypeScript の型検査と JavaScript へのコンパイル | `tsconfig.json` による型検査と，`tsconfig.build.json` による `dist/` への JavaScript・ソースマップの生成．`customConditions` で import エイリアスをソースへ解決する                                     | `typecheck`，`build`                           |
| `@types/node`                     | Node.js が提供する機能の TypeScript 型定義      | `tsconfig.json` の `types: ["node"]` で，標準モジュール，`process`，`Buffer` などの型を読み込む                                                                                                         | `typecheck`，`build`                           |
| `tsx`                             | TypeScript ファイルの実行と変更監視             | `src/index.ts` の開発時の起動，`scripts/export-test-cases.ts` のケース一覧出力，`scripts/check-test-cases.ts` のケース照合．`--conditions=development` でソースを読み，型検査は別途 `typescript` で行う | `dev`，`test:cases:export`，`test:cases:check` |
| `@modelcontextprotocol/client`    | MCP サーバーへ接続するクライアントの構築        | `test/integration/tools/getVideoInfo/registerGetVideoInfo.test.ts` のメモリ内接続と，`test/e2e/server.test.ts` の別プロセスへの stdio 接続で，Tool の公開・実行を検証する                               | `test`，`test:watch`，`test:e2e`               |
| `@modelcontextprotocol/inspector` | MCP サーバーの対話的な動作確認                  | `package.json` の `inspect` から `mcp-inspector` を起動し，ブラウザーで Tool 定義と呼び出し結果を確認する                                                                                               | `inspect`                                      |

### ソースコードとコメントの検査

各パッケージを `eslint.config.mjs` で組み合わせています．

| パッケージ                         | 一般的な役割                                           | 本プロジェクトでの利用箇所・目的                                                                                                                                                                                                               | 関連コマンド                   |
| ---------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `eslint`                           | コードを実行せずに問題を検査し，対応する問題を自動修正 | JavaScript 形式の設定と，`lib/`・`src/`・`test/`・`scripts/` の TypeScript を検査する．`no-restricted-imports`・`no-restricted-syntax` で `../` からの参照，`lib/` からアプリ・開発用コードへの依存，`src/` から開発用コードへの依存を禁止する | `lint`，`lint:fix`，コミット前 |
| `@eslint/js`                       | ESLint 公式の JavaScript 用ルール・設定                | `js.configs.recommended` を JavaScript・TypeScript の共通の検査規則として使用する                                                                                                                                                              | `lint`，`lint:fix`，コミット前 |
| `typescript-eslint`                | ESLint への TypeScript 解析・検査機能の提供            | `recommendedTypeChecked` と `projectService` により，型情報を使って未処理の Promise などを検査する                                                                                                                                             | `lint`，`lint:fix`，コミット前 |
| `globals`                          | 実行環境ごとのグローバル変数名の一覧                   | `globals.node` により，Node.js の `process` などを ESLint が未定義変数と判定しないようにする                                                                                                                                                   | `lint`，`lint:fix`，コミット前 |
| `eslint-plugin-simple-import-sort` | import のグループ分けと並べ替えを検査・自動修正        | `simple-import-sort/imports` により，JavaScript 形式の設定と TypeScript の import を標準のグループ順に揃える                                                                                                                                   | `lint`，`lint:fix`，コミット前 |
| `eslint-plugin-tsdoc`              | TSDoc 形式の文書コメントの構文検査                     | `tsdoc/syntax` により，TypeScript の文書コメントを検査する．コメントの意味や説明の十分さはレビューで確認する                                                                                                                                   | `lint`，`lint:fix`，コミット前 |
| `eslint-config-prettier`           | Prettier と競合する ESLint の規則を無効化              | 共有設定の後に適用し，整形に関する規則の競合を避ける．その後で併用可能な `curly` の `all` を有効にする．このパッケージ自体は整形を実行しない                                                                                                   | `lint`，`lint:fix`，コミット前 |

### 整形・フック・テスト・文書生成

| パッケージ    | 一般的な役割                                                  | 本プロジェクトでの利用箇所・目的                                                                                                                                                                                                                                  | 関連コマンド                                         |
| ------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `prettier`    | ソースコード・設定・文書の自動整形                            | `prettier.config.mjs` と `.prettierignore` に従い，整形・整形済みかの検査・整形差分の表示を行う                                                                                                                                                                   | `format`，`format:check`，`format:diff`，コミット前  |
| `husky`       | Git フックの設定                                              | `prepare` でフックを有効化し，コミット時に `.husky/pre-commit` を実行できるようにする                                                                                                                                                                             | `prepare`，コミット前                                |
| `lint-staged` | ステージ済みファイルを対象にしたコマンド実行                  | `.husky/pre-commit` から呼び出し，`lint-staged.config.mjs` に従って，ファイル種別ごとに ESLint・Prettier・CSpell を実行する                                                                                                                                       | コミット前                                           |
| `vitest`      | テスト実行，期待値との比較，処理の置き換え                    | `vitest.config.mjs` で探索対象を `test/**/*.test.ts` に限定し，`ssr.resolve.conditions` でソースを解決する．E2E のサーバーは別プロセスでビルド済み JavaScript を実行する．`scripts/check-test-cases.ts` では `createVitest`・`collect` による登録情報の収集に使う | `test`，`test:watch`，`test:e2e`，`test:cases:check` |
| `typedoc`     | TypeScript の型・文書コメントと Markdown から HTML 文書を生成 | `typedoc.jsonc` で指定した基盤・アプリ・テスト補助の API，日英の README・利用者向けガイド 3 種・開発資料 5 本を `docs/api/` に HTML として出力する                                                                                                                | `docs:build`                                         |
| `cspell`      | 英単語や識別子の綴りの検査                                    | `cspell.jsonc` の共有辞書と対象・除外規則で検査する．日本語の文章校正は行わない                                                                                                                                                                                   | `spellcheck`，コミット前                             |

`npm ci` は通常，インストール後に `prepare` を実行して Git フックを設定します．
CI では `HUSKY=0` を指定し，フックを設定せずに `npm run check` を実行します．
全体チェックは，型検査，ESLint，整形確認，綴り検査，テスト，ケース照合，文書生成の順に実行します．
`test` はテスト実行前のビルドも含みます．

### モジュール間の依存の可視化

| パッケージ           | 一般的な役割                                                                | 本プロジェクトでの利用箇所・目的                                                                                                                                                                                   | 関連コマンド |
| -------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| `dependency-cruiser` | JavaScript・TypeScript のモジュール間の依存の解析，規則による検査，図の出力 | `scripts/generate-dependency-graphs.mjs` で `.dependency-cruiser.mjs` の設定とプロジェクトの `typescript` を使って依存を解析し，同じ結果から Mermaid の全体図とディレクトリ別の図を `.cache/dep-graph/` に生成する | `deps:graph` |

## 依存の導入スクリプト

依存パッケージの `preinstall`・`install`・`postinstall` を実行するかは，`package.json` の `allowScripts` に記録します．
npm 11.16.0 以降は，記録のないスクリプトを実行したうえで，`npm ci` などの最後に警告します．
npm 12 以降は，記録のないスクリプトを実行しません．

現在の依存のうち導入スクリプトを持つ次の 3 つは，実行しなくても本プロジェクトの用途に影響しないため，`false`（拒否）を記録しています．

| パッケージ                        | スクリプトの処理                                                                                                   | 実行しない理由                                                                                               |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `@modelcontextprotocol/inspector` | ソースを直接取得した場合に，同梱する各クライアントの依存を導入する                                                 | 依存として導入した場合は，何もせずに終了する                                                                 |
| `esbuild`                         | プラットフォーム別の実行ファイルの有無と版を確認し，Windows 以外では起動用の JavaScript を実行ファイルへ置き換える | 実行ファイルは任意依存の `@esbuild/*` として導入され，`tsx` が使う JavaScript API はスクリプトなしで動作する |
| `protobufjs`                      | 依存元が指定する `protobufjs` の版の書き方を確かめ，推奨と異なれば警告する．`versionScheme` がない版では何もしない | 導入される版には `versionScheme` がなく，実行しても何もしない                                                |

`esbuild` は，`tsx` と Inspector が間接的に使う依存です．
`--omit=optional` で任意依存を除いて導入すると，`esbuild` の実行ファイルが見つからなくなります．
将来の版がスクリプトなしで動作しなくなった場合は，`npm run check` の `test:cases:check` が失敗します．

`protobufjs` は，`@google/genai` のトークン数を数える機能（`@google/genai/tokenizer`）だけが使う依存です．
本プロジェクトは，この機能を読み込みません．

依存の追加・更新で導入スクリプトの警告が出た場合は，`npm install-scripts ls` で対象を確認します．
スクリプトの内容を確認してから，`npm install-scripts approve` で許可するか，`npm install-scripts deny` で拒否し，この表を更新します．

## 依存を変更するとき

1. `package.json` と `package-lock.json` を更新し，追加・削除・用途変更に合わせてこの一覧を更新します．
2. バージョンだけを更新する場合も，Dependabot の Pull Request を含め，利用方法や設定の変更がないかを確認します．
3. 利用箇所・関連コマンドが，ソース・設定・`package.json` と一致することを確認します．
4. `npm run check` を実行し，検査と文書生成が成功することを確認します．

この一覧を変更するときは，`docs/development/dependencies.md` と `docs/development/ja/dependencies.md` の両方を更新します．
`docs/api/` は生成専用なので，生成された HTML を直接編集しません．
