# youtube-mcp-server

公開 YouTube 動画の基本情報を MCP クライアントから取得する，TypeScript 製の MCP サーバーです．
現在は超初版として，`get-video-info` Tool を stdio（標準入出力）経由で提供します．
YouTube Data API v3 へのアクセスには，Node.js 標準の `fetch` を使用します．

## 現在の機能

### get-video-info

入力フィールド `video` に，通常の動画 URL，短縮 URL，動画 ID のいずれかを指定します．

```json
{
  "video": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
}
```

`video` には `https://youtu.be/dQw4w9WgXcQ` や `dQw4w9WgXcQ` も指定できます．
再生開始時刻など，動画 ID の取得に不要なクエリやフラグメントは無視します．

成功時は，次の情報を `structuredContent` として返します．
同じ内容を JSON 文字列にしたテキストを，`content` にも含めます．

| フィールド           | 内容                                                               |
| -------------------- | ------------------------------------------------------------------ |
| `videoId`            | 動画 ID                                                            |
| `title`              | タイトル                                                           |
| `channelId`          | チャンネル ID                                                      |
| `channelTitle`       | チャンネル名                                                       |
| `description`        | 説明文                                                             |
| `publishedAt`        | 公開日時を表す ISO 8601 形式の文字列                               |
| `durationSeconds`    | 動画時間の総秒数                                                   |
| `thumbnails`         | 必須の配列．候補がなければ `[]`．各要素は `url`，`width`，`height` |
| `normalizedVideoUrl` | 動画 ID から生成した標準形式の YouTube 動画 URL                    |

動画 ID は必須です．
タイトルなどの取得できない値は `null` として返します．
`thumbnails` は必ず配列で返し，この応答に含めるサムネイル候補がなければ空配列 `[]` にします．
API 側の未提供と空の候補一覧は区別せず，動画に画像が存在しないことまでは表しません．
サムネイルの幅・高さが取得できない場合も，その値は `null` になります．
説明文は全文，サムネイルは取得できた候補をすべて返します．

`v0.0.0` の公開日時キー `publishedDate` は，現在の開発版では `publishedAt` に変更しています．
旧キーは返さないため，利用側の項目参照と応答スキーマを `publishedAt` へ更新してください．
UTC の ISO 8601 文字列という値の形式と，取得できない場合の `null` は維持します．

不正入力や取得失敗は，エラー説明と `isError: true` を含む Tool 実行結果として返します．
YouTube API への通信と応答本文の読み取りには 10 秒のタイムアウトを設定し，自動リトライは行いません．

### 対応範囲

- 公開動画の基本情報取得を対象とします．
- 通常 URL は `youtube.com`・`www.youtube.com` の `/watch?v=...` に対応します．
- 短縮 URL は `youtu.be`・`www.youtu.be` に対応します．
- URL のプロトコルは HTTP または HTTPS です．
- Shorts URL，embed URL，その他のホスト・特殊な URL 形式には対応していません．
- 動画検索，字幕取得，動画内容の要約・映像解析，OAuth によるアカウント連携は未実装です．
- 説明文の文字数制限とサムネイルの返却量制御は，初版以降の対応予定です．

## 環境

- Ubuntu on WSL2 / Bash
- Node.js 24 系（具体的なバージョンは `mise.toml`）
- npm（Node.js に同梱）

## 初回セットアップ

リポジトリを取得し，リポジトリのルートで次のコマンドを実行します．

```bash
mise trust
mise install
npm ci
npm run check
```

`mise trust` はこのプロジェクトの設定を信頼済みにし，`mise install` は指定バージョンのツールを入れます．
`npm ci` は `package-lock.json` どおりに依存を入れ，Git フックも準備します．
`npm run check` は型・lint・整形・綴りを確認し，ビルド，全テスト，API ドキュメントの生成・検証を実行します．
自動テストは実際の YouTube API を呼ばないため，この段階では API キーや `.env` は不要です．

## API キーの設定

実際の動画情報を取得するには，Google Cloud のプロジェクトで YouTube Data API v3 を有効化し，API キーを作成します．
手順は [YouTube Data API の公式ガイド](https://developers.google.com/youtube/v3/getting-started) を参照してください．

リポジトリのルートに `.env` を作成し，自分の API キーを設定します．

```dotenv
YOUTUBE_API_KEY=YOUR_API_KEY
```

`YOUR_API_KEY` は実際のキーへ置き換えてください．
`.env` は Git の管理対象外です．
実際のキーを README やソースコードへ記載しないでください．
`YOUTUBE_API_KEY` が未設定または空白のみの場合，サーバーは `stderr` に設定エラーを出し，終了コード `1` で終了します．

## MCP Inspector で動作確認

API キーを設定した後，次を実行します．

```bash
npm run inspect
```

サーバーをビルドし，`.env` を読み込む起動コマンドを指定して MCP Inspector を起動します．

1. ターミナルに表示された URL をブラウザーで開き，stdio サーバーに接続します．
2. Tool の一覧を取得し，`get-video-info` が表示されることを確認します．
3. `video` に公開動画の URL または ID を入力して実行します．
4. 動画情報が返ることを確認します．

終了時は接続を閉じ，ターミナルで `Ctrl+C` を押します．

この確認は実際の YouTube API を使用します．

### サーバーを直接起動する場合

`.env` を読み込んで，ビルドしたサーバーを起動するコマンドは次のとおりです．

```bash
npm run build
node --env-file=.env --enable-source-maps dist/src/index.js
```

`--env-file` は環境変数をファイルから読み込み，`--enable-source-maps` はエラー位置を元の TypeScript に対応づけます．
このサーバーは MCP クライアントとの stdio 通信を待つため，単独起動しても対話用の画面やプロンプトは表示しません．
`stdout` は MCP 通信に，`stderr` は JSON 形式の構造化ログに使用します．

`npm start` と `npm run dev` は `.env` を自動では読み込みません．
これらを使う場合は，起動元の環境変数に `YOUTUBE_API_KEY` を設定してください．

## ログとエラー応答

ログは Pino を使い，`stderr` に 1 行 1 件の JSON として出力します．
`LOG_LEVEL` は前後の空白を除去した `debug`・`info`・`warn`・`error` を受け付け，
未設定・空・不正な値は `info` とします．
設定はロガーの初回呼び出し時に読み込み，以後の環境変数の変更は反映しません．
Tool の実行関数 `getVideoInfo` は，完了時に `tool.completed` を 1 件記録し，失敗の場合も同じログにエラーを含めます．
成功時は `info`，失敗時はエラーの分類に対応する `info`・`warn`・`error` を使います．
Tool の開始と YouTube API の開始・完了を確認する場合は，`LOG_LEVEL=debug` を設定します．
API キーの設定を確認できた場合は `server.starting`，終了処理の開始時には `server.stopping` を `info` で記録します．
設定不足は `server.startup_failed`，MCP の実行時障害は `mcp.runtime_failed` を `error` で記録します．
設定した最低レベル未満のログは出力しません．

同じ Tool 呼び出しのログには，同じ `logContextId` と `toolName` が付きます．
Node.js 標準の `AsyncLocalStorage` で非同期処理に関連付けるため，取得関数や解析関数へログ用の引数を渡す必要はありません．
並行する呼び出しは別の ID になり，起動・終了など Tool の外のログにはこれらの項目を付けません．

内部実装では，Tool の入口で `withLogContext()` を一度呼びます．
ログの重大度に応じて，`logger.debug()`・`logger.info()`・`logger.warn()`・`logger.error()` を呼びます．
重大度は呼び出したメソッドで決まり，通常ログとエラーを同じ形式の引数で記録できます．
`withLogContext()` は関連付けだけを担当し，開始・完了の記録，所要時間の計測，例外の捕捉は Tool の実行関数が行います．
ログの `message` には `{name}` 形式の埋め込みを使え，対応する値を `params` へ渡します．
名前には ASCII 英字または `_` で始まる ASCII 英数字・`_` を使い，対応するキーがない箇所は置き換えずに残します．
`params` は任意のキーを持つオブジェクトで，埋め込む値は文字列化します．
整形した説明は JSON の `msg`，使った変数は `variables` に記録します．

```ts
withLogContext('get-video-info', async () => {
  logger.debug('tool.started')
  // 非同期の取得処理内で使う logger にも，同じ要求 ID が付く．
  logger.info('tool.completed', {
    message: 'Completed {operation}.',
    params: { operation: 'get-video-info' },
    outcome: 'success',
    durationMs: 245,
  })
})
```

アプリケーションの失敗は，標準の `Error` を継承する `AppError` で表します．
`src/result/errorConfigs.ts` のカタログへ，種類ごとの番号・重大度・メッセージを定義します．
例えば `YOUTUBE_HTTP_ERROR` のメッセージは `YouTube API returned HTTP {httpStatus}.` です．
生成時に `params` を渡すと埋め込みを置き換え，捕捉した元例外があれば `cause` に保持します．
エラーの種類を追加しても，その種類専用の生成関数を追加する必要はありません．

`errorConfigs` のキーから，名前を値に持つ `ERROR_NAMES` をモジュール読み込み時に自動生成します．
例えば `ERROR_NAMES.YOUTUBE_HTTP_ERROR` の値は文字列 `'YOUTUBE_HTTP_ERROR'` です．
`ERROR_NAMES` を `EN` という別名で読み込むと，`EN.YOUTUBE_HTTP_ERROR` のように名前を参照できます．
プロパティ参照を使うことで，エディターの定義への移動や名前変更を利用できます．
直接名前文字列を指定する場合も，定義されたキーを表す `ErrorName` 型で検査されます．

成功・失敗を値として返す処理では，`Result<T>` を使います．
成功は `success(data)` で作り，呼び出し元は `ok: true` と `data` を受け取ります．
失敗は `failure(name, { params, cause })` で作り，呼び出し元は `ok: false` と `error` を受け取ります．
`failure()` が内部で `AppError` を生成するため，取得・解析処理でコンストラクターを重ねて呼ぶ必要はありません．
`params` の必須性と内容は，エラーの分類によって決まります．
例えば `YOUTUBE_HTTP_ERROR` では，`params.httpStatus` が必須です．
`cause` は任意で，捕捉した元の例外などを原因として保持する場合に指定します．

```ts
import { failure, ERROR_NAMES as EN } from './src/result/index.ts'

const result = failure(EN.YOUTUBE_HTTP_ERROR, {
  params: { httpStatus: 403 },
})
// result.error.message は 'YouTube API returned HTTP 403.'．
// この生成だけでは throw せず，ログも記録しない．
```

下位の処理から受け取った失敗を上位へ返すだけなら，同じ `Result` をそのまま返します．
エラーを作り直さないため，検出時のスタックと元例外が保持されます．
Tool の入口では `result.ok` を判定し，失敗時に `logger[result.error.level]()` でカタログの重大度を選びます．
この入口で詳細ログを一度記録するため，`failure()` や失敗を伝播するだけの処理ではログを重ねません．
起動失敗や接続障害など `Result` を返さない処理では，`new AppError(name, { cause })` を使って記録します．

```ts
import { logger } from './src/logging/index.ts'
import { AppError, ERROR_NAMES as EN } from './src/result/index.ts'

logger.error('server.startup_failed', { error: new AppError(EN.CONFIG_MISSING_API_KEY) })
```

`logger` に渡す追加項目の `error` は，`AppError` を受け付けます．
標準の `Error` などを原因として記録する場合は，対応する分類の `AppError` を生成し，その `cause` に渡します．
ロガーは `AppError` から `name`・`code`・`message`・`stack` を選び，JSON の `error` に記録します．
`cause` を指定した場合は，その要約も `error.externalCause` に付けます．
原因が `Error` なら名前，文字列・数値のコード，次の原因の要約を記録し，
それ以外なら値そのものではなく `valueType` に `typeof` の結果を記録します．
`null` は `valueType: 'null'` とし，原因が循環する場合は `circular: true` で打ち切ります．
原因の `message`・`stack`・その他の追加属性は，失敗分類にかかわらず記録しません．
元の `AppError` と `cause` は変更せず，メモリー上に保持する情報とログへ出す情報を分けます．

`message` を省略すると，`AppError.message` を再展開せずに `msg` として使います．
`error` もなければ，イベント名を `params` で展開して `msg` に使います．
`params` を省略した場合は `AppError.params` を使い，指定した場合はその値だけを使います．
両者をマージせず，`AppError.params` 自体も変更しません．
`params` と `error` が両方とも未指定なら `variables` を省略します．
`AppError` の生成時とログの記録時の両方で `params` を省略した場合，`variables` は `{}` になります．

通常ログと失敗ログの両方で，ログを記録した位置と呼び出し経路を自動取得します．
エラーを作成した位置と，そのエラーをログへ記録した位置は，別の項目で確認できます．
生成用の `failure()` と `AppError`，記録用の logger の内部フレームはスタックの先頭から除外します．
そのため，検出処理や記録を依頼した処理の位置から確認できます．

| 項目                                          | 意味・出力条件                                                                                              |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `event`・`msg`                                | 出来事の識別名と，整形したログの説明                                                                        |
| `logContextId`・`toolName`                    | Tool 呼び出しごとの UUID と Tool 名．`withLogContext()` の範囲内で付ける                                    |
| `outcome`・`durationMs`                       | 成否と所要時間（ミリ秒）．Tool/API の完了ログで付ける                                                       |
| `reason`・`exitCode`                          | 終了理由と終了コード．`server.stopping` で付ける                                                            |
| `source.file`・`source.line`・`source.column` | `logger` のメソッドを呼んだファイルと，1 始まりの行・列．呼び出し位置を取得できなければ `source` 全体を省略 |
| `source.function`                             | `logger` のメソッドを呼んだ関数名．関数名が不明なら空文字                                                   |
| `stack`                                       | `logger` のメソッドを呼んだ時点の呼び出し経路                                                               |
| `error.name`・`error.code`・`error.message`   | `AppError` の種類名・数値コード・生成済みの公開用メッセージ．`error` 指定時に付ける                         |
| `error.stack`                                 | `AppError` を作成した時点の呼び出し経路．取得できなければ省略                                               |
| `error.externalCause`                         | `AppError.cause` の要約．`cause` を指定した場合だけ付ける                                                   |
| `variables`                                   | ログへ渡した `params`，または省略時に引き継いだ `AppError.params`                                           |

`source.file` は実行環境の絶対パスまたはファイル URL です．
ソースマップが利用できる場合は，元の TypeScript の位置へ対応付けます．
ビルド後の起動で `--enable-source-maps` を指定すると，スタック内の位置も TypeScript へ対応付けられます．
`npm start` と `npm run inspect` の起動コマンドには，このオプションを含めています．

`getVideoInfo` が生成する失敗応答には，`isError: true` と公開用の説明・数値コードを含むテキストを返します．
スタックや原因例外は含めません．
例えば HTTP 403 は `YouTube API returned HTTP 403. [3003]` です．
数値コードは v1.0.0 で確定するまで暫定とします．

`video` の欠落や文字列以外の入力は，`getVideoInfo` の実行前に MCP SDK が拒否します．
この場合は SDK の入力検証エラーを返し，アプリケーションのエラー番号は付けません．

`params` には公開可能な値だけを渡し，API キー，入力動画 URL，動画情報，API レスポンス本文を入れません．
YouTube 応答の JSON 構文エラーも，取得処理は元例外を `cause` にそのまま保持します．
本文断片を含む可能性がある元例外のメッセージは，ロガーが原因の要約を作る際に出力対象から外します．
ロガーの初期化時に `YOUTUBE_API_KEY` を読み取り，前後の空白を除去した値が空でなければ，
出力 JSON の文字列値に含まれる完全一致部分を `[Redacted]` に置き換えます．
プロパティ名，キーのエンコード形，その他の秘密情報は除去しないため，ログへ渡す内容は公開可能な情報に限定します．

出力は非同期とし，未出力バッファの上限は 256 KiB です．
`EAGAIN`・`EBUSY` による一時的な出力障害は最大 3 回再試行し，未出力データを書き出せたときに回数を戻します．
容量超過では新しいログを捨て，初期化失敗や回復できない出力障害ではログを停止し，再初期化しません．
ログの整形や JSON への変換に失敗した場合は，その 1 件だけを捨てます．
終了要求を受けた時点で，1 秒後に残る処理を打ち切るタイマーを設定します．
接続の終了処理とそのエラー記録を終え，実行中の Tool が成功・失敗・中止のいずれかで終了するまで待ちます．
その後，ログの新規受付を止め，受付済みログの出力完了を待ちます．
接続・Tool・ログの終了待ちには，終了要求時に設定した共通の 1 秒期限を適用します．
この期限はイベントループが動作することを前提とし，CPU 占有などによる遅延を含む厳密な終了時間は保証しません．
ログの保存成功は Tool の応答条件にしません．
通常の接続終了は終了コード `0`，設定不足は `1`，SIGINT は `130`，SIGTERM は `143` です．
既に非ゼロの終了コードが設定されている場合は，その値を優先します．

### 実装の分担

再利用する基盤をルート直下の `lib/`，アプリ固有の定義・処理を `src/` に置きます．
`src/` が `lib/` を利用し，`lib/` は `src/` を import しません．
基盤は設定・定義を引数で受け取るため，YouTube のエラー名や環境変数名を持ちません．
一つの npm パッケージとして管理し，別パッケージへの分割や import エイリアスは必要としません．

ログを呼ぶ処理は `src/logging/index.ts` の `logger` と `withLogContext` を使います．
`createLogging` にレベル一覧・設定取得関数・項目の変換関数を渡し，アプリで共有するロガーを一度生成します．
Pino と出力先の生成は初回のログ呼び出しまで遅延し，終了状態は生成したロガーごとに独立します．

エラーの分類は `src/result/errorConfigs.ts` に置き，`createAppErrorClass(errorConfigs)` でアプリのクラスを一度生成します．
アプリは `src/result/index.ts` から `success`・`failure`・`AppError`・`ERROR_NAMES` と関連型を読み込みます．
基盤の `Result<T, E>` は失敗の型を選べますが，アプリには `E` を `AppError` に固定した `Result<T>` を公開します．
基盤の `failure(error)` は既存の値を包み，アプリの `failure(name, options)` は分類名からエラーを生成して包みます．

設定は担当する機能の近くへ置きます．
ログの環境設定は `src/logging/config.ts`，終了コードは利用する `src/index.ts` の非公開定数とします．
`src/formatValidationIssues.ts` は，Zod の問題一覧をアプリの表示用パスと詳細の形式へ接続する処理です．

| ファイル                            | 担当                                                                             |
| ----------------------------------- | -------------------------------------------------------------------------------- |
| `lib/message.ts`                    | 名前付き変数の展開と，共通型 `MessageParams`                                     |
| `lib/result/index.ts`               | 汎用の `Result<T, E>` と，既存の成功値・失敗値を包む関数                         |
| `lib/result/createAppErrorClass.ts` | エラー定義を受け，本文・原因・生成位置を保持するクラスを生成                     |
| `lib/logger/index.ts`・`types.ts`   | ログレベル一覧からのメソッド生成，型，呼び出し位置・スタックの取得               |
| `lib/logger/loggerManager.ts`       | Pino と stderr の初期化・終了管理，伏字処理の接続                                |
| `lib/logger/redactLogLine.ts`       | JSON の文字列値に含まれる指定値の伏字化                                          |
| `lib/logger/summarizeCause.ts`      | 原因を名前・コード・値の種類に限定して要約                                       |
| `src/logging/config.ts`             | レベル一覧，Zod による環境設定の検証，サーバー情報と出力設定                     |
| `src/logging/index.ts`              | 共有ロガーの組立て，Tool の非同期コンテキストの管理・受け渡し                    |
| `src/logging/formatRecord.ts`       | ログ本文と出力項目の選別・整形                                                   |
| `src/result/errorConfigs.ts`        | エラー分類ごとの番号・推奨ログレベル・テンプレートと名前の定数                   |
| `src/result/index.ts`               | アプリ用の `AppError`・`Result<T>` と生成関数の公開                              |
| `src/formatValidationIssues.ts`     | Zod の問題を，表示用のパスと説明の一覧へ変換                                     |
| `src/serverInfo.ts`                 | MCP とログが共有するサーバー名とバージョン                                       |
| `src/tools/registerGetVideoInfo.ts` | get-video-info の定義・登録，実行中の処理の追跡と終了待ち                        |
| `src/tools/getVideoInfo.ts`         | 動画情報の取得処理，完了ログ，MCP 応答への変換                                   |
| `src/index.ts`                      | API キーの確認，起動，障害通知，終了コード，接続・Tool・ログの終了順序と共通期限 |

`tsconfig.build.json` の `rootDir` は `.` とし，`lib/` と `src/` をともにビルドします．
出力先は `dist/lib/` と `dist/src/` で，起動ファイルは `dist/src/index.js` です．
型検査・ESLint・TypeDoc も，両方のソースディレクトリを対象とします．
各 API の引数，戻り値，省略時の動作はソースの TSDoc に記載し，`npm run docs:build` で API ドキュメントを生成できます．

## テスト

単体・結合・E2E テストを実行します．

```bash
npm test
```

| 種類 | 配置                | 確認する範囲                                                                  |
| ---- | ------------------- | ----------------------------------------------------------------------------- |
| 単体 | `test/unit/`        | 各関数の正常系・異常系                                                        |
| 結合 | `test/integration/` | Tool の処理から正規化・取得・解析・応答生成までの連携                         |
| E2E  | `test/e2e/`         | 別プロセスのサーバー起動，stdio 接続，Tool の公開・実行，起動エラー，終了処理 |

自動テストでは YouTube API の応答をテスト用データへ置き換えます．
E2E ではビルド済みの `dist/src/index.js` を起動し，MCP クライアントとの通信や，接続終了・シグナル受信時の終了処理を確認します．
実際の YouTube API との疎通は，Inspector による確認で補います．

E2E だけを実行する場合は `npm run test:e2e`，単体・結合テストを変更監視付きで実行する場合は `npm run test:watch` を使います．
`npm test` と `npm run test:e2e` は，テスト前にサーバーをビルドします．
`vitest.config.mjs` の `include` で，実行対象を `test/**/*.test.ts` に限定しています．
TypeDoc が `docs/api/` へコピーしたテストファイルは，実行対象に含めません．

### ケースの説明定義

ケース名・条件・期待する振る舞いの説明は，1 テストファイルに対応する定義を 1 ファイルにまとめます．
入力値・比較に使う期待値・mock・検証処理は，各 `*.test.ts` に置きます．
説明定義は `test/cases/` 以下でテスト本体の配置に合わせます．
例えば `test/unit/lib/message.test.ts` の説明は，
[test/cases/unit/lib/message.ts](test/cases/unit/lib/message.ts) に置きます．

| 分類 | 個別の説明定義            | 分類全体の集約入口                                     |
| ---- | ------------------------- | ------------------------------------------------------ |
| 単体 | `test/cases/unit/`        | [test/cases/unit.ts](test/cases/unit.ts)               |
| 結合 | `test/cases/integration/` | [test/cases/integration.ts](test/cases/integration.ts) |
| E2E  | `test/cases/e2e/`         | [test/cases/e2e.ts](test/cases/e2e.ts)                 |

個別ファイルは `testFile` と `cases` を持つ `CaseSuite` を公開します．
`testFile` は対応するテスト本体のパスであり，説明定義のパスではありません．
`as const satisfies CaseSuite` で形式を確認し，ケース名やパターン名の具体的な型を保持します．
説明定義が読み込むのは共通型だけで，Vitest・テスト本体・製品コードは読み込みません．

各ケースは固定の `id`，英語の `title`・`condition`・`expectedResult` を持ちます．
`expectedResult` は期待する振る舞いの説明文であり，`expect` へ渡す実行用の期待値とは別です．
通常のテストは対応する個別定義を直接 import し，`caseTitle` で定義を参照します．
実行結果にも固定 ID を表示します．

`it.each` の共通説明は検証項目へ，パターン固有の説明は `patterns` へ記載します．
`caseRows` は定義とテスト内の実行データを同じキーで結び付け，パターンの欠落・余分なキーを検出します．
表示順や説明文を変える場合もキーを維持すると，ケースの ID は変わりません．
追加例は [message.test.ts](test/unit/lib/message.test.ts) と，対応する個別定義を参照してください．
[vitest.config.mjs](vitest.config.mjs) では，`it.each` へ渡す名前の省略を無効にし，実行結果へ固定 ID と名称を完全に残します．

分類別の集約入口は個別定義を明示的に import し，オブジェクトの記載順で一覧の順序を定めます．
新しいテストファイルを追加するときは，対応する個別定義を作り，所属分類の集約入口にも登録します．
全分類の入口は [test/cases/index.ts](test/cases/index.ts) です．
[helpers.ts](test/cases/helpers.ts) の `listCases` は，テストを起動せず，パターンごとの説明一覧を返します．
一覧生成・照合・翻訳と，全件を検査する `catalog.test.ts`・`render.test.ts` は，この集約入口を使用します．
この 2 テストも自分自身の説明は個別定義から読み，検査対象の全件データを `testCases` から読みます．
説明文と実際の検証内容の意味が一致することは，テスト変更時に併せてレビューします．

### ケース定義と登録済みテストの照合

説明定義の ID と，Vitest に登録されたテストの ID・ファイル配置を照合します．
ケース全体の登録漏れに加え，`it.each` の各パターンも既存の固定 ID で確認します．

```bash
npm run test:cases:check
```

引数やオプションはなく，単体・結合・E2E の全分類を対象とします．
ID のないテスト，未定義・未登録の ID，重複，定義と異なるファイル配置があると，問題を表示して終了コード 1 で終了します．
収集中のエラーや登録件数 0 件も失敗とし，一致した場合は件数を表示して終了コード 0 で終了します．

Vitest は import・`setupFiles` で指定したファイル・`describe` などの登録処理を評価します．
`it` の検証用の関数や，`beforeAll`・`beforeEach` などに登録した前後処理の関数は実行しません．
`skip`・`todo` は登録済みとして照合し，実行対象を限定する `.only` はエラーにします．
テスト名の先頭にある `[固定 ID]` は，このリポジトリの規約です．
[check-test-cases.ts](scripts/check-test-cases.ts) が登録一覧を取得し，
[check.ts](scripts/test-cases/check.ts) の `checkCaseRegistrations` が定義との対応を検査します．

この照合は `npm run check` に含まれ，ローカルと CI の両方で実行されます．
検証処理の成否は `npm test` で確認し，説明文と検証内容の意味の一致はレビューで確認します．

### ケース一覧の生成

リポジトリのルートで次を実行すると，説明定義から英語の Markdown 表と CSV を生成します．
テストや MCP サーバーは起動しません．

```bash
npm run test:cases:export
```

出力先はリポジトリ内の `.cache/test-cases/en/` です．
このコマンドに引数やオプションはありません．

| 分類 | Markdown         | CSV               |
| ---- | ---------------- | ----------------- |
| 単体 | `unit.md`        | `unit.csv`        |
| 結合 | `integration.md` | `integration.csv` |
| E2E  | `e2e.md`         | `e2e.csv`         |

両形式は `ID`・`Name`・`Condition`・`Expected result`・`Test file` の同じ 5 列を持ちます．
通常ケースは 1 行，複数パターンはパターンごとに 1 行となり，説明定義の順序を保持します．
`Expected result` は期待する振る舞いの説明であり，実行したテストの合否ではありません．

生成処理は必要なディレクトリを作成し，同名の 6 ファイルを上書きします．
同じ出力先にあるほかのファイルは削除しません．
生成物は Git と Prettier の対象外です．
手編集せず，`test/cases/` の説明定義を修正して再生成してください．
日時を含めないため，同じ定義からは同じ内容を生成します．
日本語への翻訳はこのコマンドには含みません．

## 開発コマンド

依存パッケージの役割と利用箇所は，[依存パッケージ一覧](docs/dependencies.md) を参照してください．
依存の追加・削除・用途変更時には，一覧も更新してください．

| コマンド                    | 用途                                                                       |
| --------------------------- | -------------------------------------------------------------------------- |
| `npm run dev`               | TypeScript を変更監視付きで実行．終了は `Ctrl+C`                           |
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
| `npm start`                 | `dist/src/index.js` を実行                                                 |
| `npm run inspect`           | ビルド後，MCP Inspector を起動                                             |
| `npm run check`             | 型・lint・整形・綴り・ビルド・全テスト・ケース照合・API ドキュメントを検査 |
| `npm run docs:build`        | TypeDoc で API ドキュメントを生成・検証                                    |

`npm run format:diff` は，[差分表示スクリプト](scripts/format-diff.sh)を Bash で実行します．
差分の有無にかかわらず正常終了し，整形処理や差分表示の実行エラーでは非ゼロで終了します．

`npm run docs:build` の生成先は `docs/api/` です．
生成後，`docs/api/index.html` をブラウザーで開いて確認できます．
生成物は Git の管理対象外です．
TypeDoc の警告も失敗として扱います．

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
