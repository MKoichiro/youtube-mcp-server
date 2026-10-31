# youtube-mcp-server

公開 YouTube 動画の基本情報を MCP クライアントから取得する，TypeScript 製の MCP サーバーです．
`get-video-info` Tool を stdio（標準入出力）または Streamable HTTP 経由で提供します．
引数を省略した場合は stdio で起動します．
YouTube Data API v3 へのアクセスには，公式 SDK の `@googleapis/youtube` を使用します．

## 現在の機能

### get-video-info

MCP の初期化応答に示すサーバー名は `@bird-at-nemo/youtube-mcp-server`，バージョンは `0.1.0` です．
`get-video-info` は公開動画の情報を読む Tool として `readOnlyHint: true` を公開します．
この節は，このリポジトリの現在の実装を説明します．
公開 npm 版の `0.1.0` は，文字列フィールド `video` で動画を 1 件だけ受け取る旧形式です．

入力オブジェクトの必須フィールド `videos` に，1〜50 件の配列を指定します．
各要素の `video` には，対応する YouTube 動画 URL または 11 文字の動画 ID を文字列で指定します．
1 件だけ取得する場合も配列で指定します．

```json
{
  "videos": [
    { "video": "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
    { "video": "https://youtu.be/abcdefghijk" }
  ]
}
```

`video` には `https://youtu.be/dQw4w9WgXcQ`，
`https://www.youtube.com/shorts/dQw4w9WgXcQ`，`dQw4w9WgXcQ` なども指定できます．
再生開始時刻など，動画 ID の取得に不要なクエリやフラグメントは無視します．

成功時の Tool 結果は `isError: false` で，入力の順序・件数・重複を保った結果の配列を返します．
`content` には，同じ配列を JSON 文字列にしたテキストを 1 件含めます．
`structuredContent` の形は，MCP のプロトコル版によって次のように異なります．

| プロトコル版 | `structuredContent`        |
| ------------ | -------------------------- |
| `2026-07-28` | 結果の配列                 |
| `2025-11-25` | `{ "result": 結果の配列 }` |

`2025-11-25` の `result` は MCP SDK が付ける包装で，配列の各要素が持つ `result` とは階層が異なります．
配列の各要素は，`input`・`result`・`error` のすべてのキーを必ず持ちます．

| フィールド | 型                        | 内容                                                                    |
| ---------- | ------------------------- | ----------------------------------------------------------------------- |
| `input`    | 文字列                    | 入力の `video` に指定した文字列そのもの                                 |
| `result`   | オブジェクトまたは `null` | 動画情報．取得できなければ `null`                                       |
| `error`    | オブジェクトまたは `null` | 入力単位の失敗を表す数値の `code` と文字列の `message`．なければ `null` |

`result` と `error` の組合せで，入力ごとの状態を区別します．

| 入力の状態                           | `result` | `error`             |
| ------------------------------------ | -------- | ------------------- |
| 動画情報を取得できた                 | 動画情報 | `null`              |
| YouTube API が動画を返さなかった     | `null`   | `null`              |
| URL／ID の形式が不正                 | `null`   | `code` と `message` |
| YouTube API が返した動画の項目が不正 | `null`   | `code` と `message` |

`error` の `code` は形式不正なら 2001〜2005，動画の項目が不正なら 3006 で，[エラー番号の一覧](#エラー応答)に対応します．
`message` は固定の説明文で，入力の URL や ID を含みません．

要素の `result` が持つ動画情報は，次のすべてのキーを必ず持ちます．
`undefined` やキーの欠落ではなく，項目に応じて `null` または `[]` を使います．

| フィールド           | 型                  | 内容                                                |
| -------------------- | ------------------- | --------------------------------------------------- |
| `videoId`            | 文字列              | 要求した動画の 11 文字の ID                         |
| `title`              | 文字列または `null` | タイトル．取得できなければ `null`                   |
| `channelId`          | 文字列または `null` | チャンネル ID．取得できなければ `null`              |
| `channelTitle`       | 文字列または `null` | チャンネル名．取得できなければ `null`               |
| `description`        | 文字列または `null` | 説明文．取得できなければ `null`                     |
| `publishedAt`        | 文字列または `null` | UTC の ISO 8601 日時．取得できなければ `null`       |
| `durationSeconds`    | 整数または `null`   | 総秒数．非負の安全な整数，または未取得を表す `null` |
| `thumbnails`         | 配列                | サムネイル候補．候補がなければ `[]`                 |
| `normalizedVideoUrl` | 文字列              | 動画 ID から生成した標準形式の YouTube 動画 URL     |

`thumbnails` の各要素は，空でない文字列の `url`，整数または `null` の `width`・`height` をすべて含みます．
幅と高さはピクセル単位の非負の安全な整数です．
`url` の構文や到達可能性は検証しません．
次は 3 件の入力に対する `2026-07-28` の Tool 結果の例で，動画の実際の情報を示すものではありません．
1 件目は取得成功，2 件目は YouTube API が返さなかった動画，3 件目は形式不正の入力です．

```json
{
  "isError": false,
  "structuredContent": [
    {
      "input": "dQw4w9WgXcQ",
      "result": {
        "videoId": "dQw4w9WgXcQ",
        "title": "Example title",
        "channelId": null,
        "channelTitle": null,
        "description": null,
        "publishedAt": null,
        "durationSeconds": null,
        "thumbnails": [],
        "normalizedVideoUrl": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
      },
      "error": null
    },
    {
      "input": "https://youtu.be/bbbbbbbbbbb",
      "result": null,
      "error": null
    },
    {
      "input": "not-a-video",
      "result": null,
      "error": {
        "code": 2001,
        "message": "Expected a YouTube video URL or an 11-character video ID."
      }
    }
  ],
  "content": [
    {
      "type": "text",
      "text": "[{\"input\":\"dQw4w9WgXcQ\",\"result\":{\"videoId\":\"dQw4w9WgXcQ\",\"title\":\"Example title\",\"channelId\":null,\"channelTitle\":null,\"description\":null,\"publishedAt\":null,\"durationSeconds\":null,\"thumbnails\":[],\"normalizedVideoUrl\":\"https://www.youtube.com/watch?v=dQw4w9WgXcQ\"},\"error\":null},{\"input\":\"https://youtu.be/bbbbbbbbbbb\",\"result\":null,\"error\":null},{\"input\":\"not-a-video\",\"result\":null,\"error\":{\"code\":2001,\"message\":\"Expected a YouTube video URL or an 11-character video ID.\"}}]"
    }
  ]
}
```

形式が正しい入力の動画 ID は，重複を除いて一回の YouTube API 要求でまとめて取得します．
同じ動画を複数の入力で指定した場合も，結果は入力ごとに返します．
全件が形式不正の場合は YouTube API を呼ばず，同じ形式の配列を返します．
YouTube API の応答に要求していない動画 ID や重複した動画 ID が含まれる場合は，
応答全体の不正としてエラー番号 `3006` を返します．
動画 ID は正しく，他の項目が不正な動画は，その入力の `error` だけを `3006` にして他の結果を返します．
タイトルなどの取得できない値は `null` として返します．
`thumbnails` は必ず配列で返し，この応答に含めるサムネイル候補がなければ空配列 `[]` にします．
API 側の未提供と空の候補一覧は区別せず，動画に画像が存在しないことまでは表しません．
サムネイルの幅・高さが取得できない場合も，その値は `null` になります．
説明文は全文，サムネイルは取得できた候補をすべて返します．

`v0.0.0` の公開日時キー `publishedDate` は，`v0.0.1` では `publishedAt` に変更しています．
旧キーは返さないため，利用側の項目参照と応答スキーマを `publishedAt` へ更新してください．
UTC の ISO 8601 文字列という値の形式と，取得できない場合の `null` は維持します．
YouTube API の公開日時は，`Z` または `+09:00` のような時差を含む日時だけを受理し，UTC へ変換します．
日付だけ・時差のない日時・存在しない日付は，API 応答不正のエラーにします．
この日時検証は API 応答に適用し，入力 URL・ID の検証とは分けて行います．

URL／ID の形式不正は，要求全体の失敗ではなく，該当する入力の `error` として返します．
YouTube API の通信の失敗と応答全体の不正は，形式不正の入力が混在していても要求全体の失敗とし，
エラー説明と `isError: true` を含む Tool 実行結果として返します．
YouTube API への通信と応答本文の読み取りには 10 秒のタイムアウトを設定し，自動リトライは行いません．

### 対応範囲

公開動画の基本情報取得を対象とします．
動画 ID 単独，または次の表に示すホストとパスの組合せを受け付けます．
`ID` は ASCII 英数字・`_`・`-` からなる 11 文字です．
URL のプロトコルは HTTP または HTTPS を指定してください．

| ホスト                                             | 対応するパス                                                           |
| -------------------------------------------------- | ---------------------------------------------------------------------- |
| `youtube.com`・`www.youtube.com`・`m.youtube.com`  | `/watch?v=ID`，`/shorts/ID`，`/live/ID`，`/embed/ID`，旧形式の `/v/ID` |
| `music.youtube.com`                                | `/watch?v=ID`                                                          |
| `youtu.be`・`www.youtu.be`                         | `/ID`                                                                  |
| `youtube-nocookie.com`・`www.youtube-nocookie.com` | `/embed/ID`                                                            |

同じ動画 ID であれば，対応するどの形式でも同じ動画の基本情報を取得します．
`watch?v=ID&list=...` は `v` の動画 1 件を対象とし，時刻・再生リストなどの追加情報は取得条件にしません．
URL の受理は動画情報の取得成功を保証するものではなく，取得できるかは YouTube API の応答で判定します．

- 表にないホストやパス，動画 ID の後ろに余分なパスを付けた URL は受け付けません．
- `/embed/videoseries`・`/embed/live_stream` は単一動画を指定しないため，受け付けません．
- `/embed/watch?v=ID`・`/live/watch?v=ID`・`/shorts/watch?v=ID` のような混合形式は受け付けません．
- チャンネル・プレイリスト・クリップの URL，`attribution_link`・`redirect` のような別 URL を内包する形式は対象外です．
- 動画検索，字幕取得，動画内容の要約・映像解析，OAuth によるアカウント連携は未実装です．
- 説明文の文字数制限とサムネイルの返却量制御は，初版以降の対応予定です．

## 環境

- Ubuntu on WSL2 / Bash
- Node.js 24 系（リポジトリでの開発時の固定版は `mise.toml`）
- npm（Node.js に同梱）

## 初回セットアップ

公開 npm 版を利用する場合は，[npm 配布版の登録](#npm-配布版を-npx-で登録する場合)へ進んでください．
以下は，リポジトリから利用・開発する場合の手順です．
リポジトリを取得し，そのルートで次のコマンドを実行します．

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

npm 配布版では，MCP クライアントの環境変数設定へ `YOUTUBE_API_KEY` を保存します．
設定例は [npm 配布版の登録](#npm-配布版を-npx-で登録する場合)を参照してください．

リポジトリから起動する場合は，[.env.example](.env.example) をルートの `.env` へコピーし，自分の API キーを設定します．
この例にはログと HTTP の設定も含めています．

```dotenv
YOUTUBE_API_KEY=replace_with_your_api_key
```

`replace_with_your_api_key` は実際のキーへ置き換えてください．
`.env` は Git の管理対象外です．
実際のキーを README やソースコードへ記載しないでください．
`YOUTUBE_API_KEY` が未設定または空白のみの場合，サーバーは `stderr` に設定エラーを出し，終了コード `1` で終了します．

## MCP クライアントへの登録

stdio サーバーは，リポジトリでビルドしたものと，公開 npm 配布版のどちらも登録できます．
公開 npm 版を使う場合は，[npm 配布版の登録](#npm-配布版を-npx-で登録する場合)を参照してください．
リポジトリから起動する場合は，先に「初回セットアップ」と「API キーの設定」を完了し，
リポジトリのルートで `npm run build` を実行してください．
登録は一度行えば，接続時のサーバー起動を MCP クライアントが担当します．
ここでは，設定ファイルを編集する方法と，Codex の登録コマンドを使う方法を示します．
設定の形式や登録コマンドはクライアントによって異なるため，使用するクライアントに対応する方法を選んでください．

### 設定ファイルで登録する場合

次は，Claude Desktop などの `mcpServers` 形式に対応するクライアントの設定例です．
`/path/to/youtube-mcp-server` をリポジトリの絶対パスに置き換え，既存の設定へ `youtube` を追加してください．

```json
{
  "mcpServers": {
    "youtube": {
      "command": "node",
      "args": [
        "--env-file=/path/to/youtube-mcp-server/.env",
        "--enable-source-maps",
        "/path/to/youtube-mcp-server/dist/src/index.js"
      ]
    }
  }
}
```

`command` はサーバーを起動する Node.js，`args` は Node.js へ渡す引数です．
`--env-file` で API キーなどを読み込み，`--enable-source-maps` でエラーの位置を TypeScript に対応付けます．
`.env` と `index.js` は，クライアントが実行される環境から参照できる絶対パスを指定してください．
クライアントが `node` を見つけられない場合は，その環境の Node.js の絶対パスを `command` に指定します．

設定ファイルの場所や形式はクライアントの手順を確認してください．
例えば Claude Desktop と VS Code は設定形式が異なります．
Claude Desktop の設定と確認方法は [MCP SDK のガイド](https://py.sdk.modelcontextprotocol.io/get-started/real-host/) を参照してください．
Windows 側のクライアントから WSL 内の Node.js や `/home/...` のパスをそのまま使えるとは限りません．
クライアントとサーバーの実行環境を揃え，その環境で参照可能なパスを指定してください．

### 登録コマンドを使う場合：Codex

Codex のコマンドラインが同じ WSL 環境にあり，`node` が利用できる場合は，
リポジトリのルートで次のコマンドを実行して登録できます．

```bash
codex mcp add youtube -- "$(command -v node)" "--env-file=$(pwd)/.env" --enable-source-maps "$(pwd)/dist/src/index.js"
```

`codex mcp add youtube` は `youtube` という名前で登録し，`--` より後ろはサーバーの起動コマンドです．
`command -v node` は Node.js のパス，`pwd` は現在のディレクトリの絶対パスを取得します．
`.env` から API キーを読み込むため，コマンドにキーの値を記入する必要はありません．
`node --version` で，登録前に Node.js 24 を利用できることを確認してください．

登録内容は次のコマンドで確認できます．

```bash
codex mcp list
```

これは設定の一覧を表示するコマンドです．
接続と Tool の実行はクライアント側で別途確認してください．
登録名 `youtube` を既に使用している場合は，別の名前を選んでください．

### npm 配布版を npx で登録する場合

公開 npm パッケージ `@bird-at-nemo/youtube-mcp-server@0.1.0` を，`npx` で起動できます．
リポジトリの取得，`npm ci`，ビルド，`.env` の作成は不要です．
API キーの取得方法は [API キーの設定](#api-キーの設定)を参照してください．
MCP クライアントに起動方法と API キーを保存すると，接続時にクライアントが stdio サーバーを起動します．

クライアントが `npx` を実行する環境には，Node.js 24 系と npm が必要です．
ターミナルと MCP クライアントでは PATH が異なる場合があるため，クライアントからも Node.js 24 が使われることを確認してください．
初回のパッケージ取得にはネットワーク接続が必要です．

起動コマンド・引数・環境変数を UI で入力できるクライアントでは，次の内容を保存します．

| 設定項目                    | 値                                             |
| --------------------------- | ---------------------------------------------- |
| 起動コマンド                | `npx`                                          |
| 引数（順番どおりの 2 項目） | `-y`，`@bird-at-nemo/youtube-mcp-server@0.1.0` |
| 環境変数                    | `YOUTUBE_API_KEY` に自分の API キーを設定      |

`mcpServers` 形式に対応するクライアントの設定ファイルでは，次のように `npx` とパッケージ名を指定します．
`replace_with_your_api_key` は自分の API キーに置き換えてください．

```json
{
  "mcpServers": {
    "youtube": {
      "command": "npx",
      "args": ["-y", "@bird-at-nemo/youtube-mcp-server@0.1.0"],
      "env": {
        "YOUTUBE_API_KEY": "replace_with_your_api_key"
      }
    }
  }
}
```

`-y` は必要なパッケージの取得確認を省略し，`@0.1.0` はサーバーパッケージの版を指定します．
`env` は起動するサーバーへ API キーを渡します．
スタック内の位置を元の TypeScript に対応付けたい場合は，
任意で環境変数 `NODE_OPTIONS` に `--enable-source-maps` を追加できます．

Codex の登録コマンドを使う場合は，次のように登録できます．
API キーの入力は画面に表示されません．

```bash
read -r -s -p 'YouTube API キー: ' youtube_mcp_api_key
printf '\n'
codex mcp add youtube --env "YOUTUBE_API_KEY=$youtube_mcp_api_key" -- npx -y @bird-at-nemo/youtube-mcp-server@0.1.0
unset youtube_mcp_api_key
```

`read -r -s` は入力されたキーをシェル変数へ受け取り，`-s` により入力を表示しません．
`--env` はサーバー起動時の環境変数として登録し，`unset` はシェル変数を削除します．
API キーは Codex の設定に保存されます．
既に `youtube` を登録している場合は，別の登録名を選んでください．

登録後はクライアントから接続し，`get-video-info` に公開動画の URL または ID を渡して，動画情報が返ることを確認してください．

## MCP Inspector で動作確認

以下は，リポジトリから起動するサーバーの確認手順です．
「初回セットアップ」と「API キーの設定」を完了した後，次を実行します．

```bash
npm run inspect
```

サーバーをビルドし，`.env` を読み込む起動コマンドを指定して MCP Inspector を起動します．

1. ターミナルに表示された URL をブラウザーで開き，stdio サーバーに接続します．
2. Tool の一覧を取得し，`get-video-info` が表示されることを確認します．
3. `videos` に，`{ "video": "公開動画の URL または ID" }` を要素とする配列を入力して実行します．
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

`npm start`，`npm run dev`，`npm run start:http`，`npm run dev:http` は `.env` を自動では読み込みません．
これらを使う場合は，起動元の環境変数に `YOUTUBE_API_KEY` などを設定してください．

### Streamable HTTP で起動する場合

stdio と同じ入口に `--transport http` を指定します．
サーバーは `127.0.0.1` のみに待ち受け，既定の接続先は `http://127.0.0.1:3000/mcp` です．

```bash
npm run build
node --env-file=.env --enable-source-maps dist/src/index.js --transport http
```

`--transport` は `stdio` または `http` を選び，省略時は `stdio` になります．
一つのプロセスでは選択した方式だけを起動します．
不正な値，未知のオプション，余分な位置引数は，`stderr` へ `reason: 'invalid_arguments'` を記録し，終了コード `1` で終了します．

環境変数を設定済みなら，`npm run start:http` でビルド済みサーバーを起動できます．
`npm run dev:http` は TypeScript の変更を監視して再起動します．
どちらも起動前のビルドや `.env` の読み込みは行いません．
HTTP の起動完了は `stderr` の `server.started` で確認し，クライアントには接続先 URL を指定してください．
Inspector を使う場合も，HTTP サーバーを別に起動し，Streamable HTTP の接続先へこの URL を指定します．
終了時は `Ctrl+C` を押します．

| 環境変数               | 未設定時                    | 設定内容                               |
| ---------------------- | --------------------------- | -------------------------------------- |
| `HTTP_PORT`            | `3000`                      | 十進数字による `1`〜`65535` の整数     |
| `HTTP_ALLOWED_HOSTS`   | `localhost,127.0.0.1,[::1]` | 受信 Host の hostname を許可する一覧   |
| `HTTP_ALLOWED_ORIGINS` | `localhost,127.0.0.1,[::1]` | 受信 Origin の hostname を許可する一覧 |

一覧は comma 区切りで指定し，各要素の前後の空白を除去して小文字へ揃え，重複を除きます．
明示した一覧は既定値を置き換えます．
未設定と空文字は区別し，空文字・空要素・ワイルドカード・非 ASCII 文字・URL・port 付きの設定は拒否します．
例えば Origin の許可には `example.com` を指定し，`https://example.com:443` は指定しません．
IPv6 は `[::1]` のような角括弧付きの正規形を使います．
両一覧は hostname 単位で検査し，同じ hostname の scheme や port の違いは制限しません．
Origin が付かない要求は許可し，付く場合は一覧と照合します．
HTTP 設定の不正は `1002`，API キーの不足は `1001` の設定エラーで終了します．
stdio では HTTP 設定を読み取りません．

`/mcp` 以外は `404`，不許可の Host／Origin は `403` で拒否します．
要求本文の上限は 4 MiB，headers の上限は 16 KiB です．
headers の受信期限は 60 秒，要求全体の受信期限は 300 秒，応答後の keep-alive 待機は 5 秒です．
これらは HTTP の受信・接続の設定であり，YouTube API の 10 秒タイムアウトとは別です．
HTTP 要求一つの失敗や切断でサーバー全体を止めず，次の要求を受け付けます．

外部クライアントから接続する場合は，同じマシンで HTTPS proxy／tunnel を用意し，アクセス制御を設定してください．
Host／Origin の許可設定は利用者認証ではありません．
実際に届く Host と Origin の hostname を一覧へ設定し，外部接続と切断伝播を個別に確認する必要があります．
任意の外部クライアントや proxy との互換性は，自動テストだけでは確認できません．
`0.0.0.0` への待受変更や，Docker の通常の port 公開による接続は提供していません．

## ログとエラー応答

ログは Pino を使い，`stderr` に 1 行 1 件の JSON として出力します．
`LOG_LEVEL` は前後の空白を除去した `debug`・`info`・`warn`・`error` を受け付け，
未設定・空・不正な値は `info` とします．
設定はロガーの初回呼び出し時に読み込み，以後の環境変数の変更は反映しません．
Tool の実行関数 `getVideoInfo` は，完了時に `tool.completed` を 1 件記録し，失敗の場合も同じログにエラーを含めます．
成功時は `info`，失敗時はエラーの分類に対応する `info`・`warn`・`error` を使います．
Tool の開始と YouTube API の開始・完了を確認する場合は，`LOG_LEVEL=debug` を設定します．
API キーの設定を確認できた場合は `server.starting`，終了処理の開始時には `server.stopping` を `info` で記録します．
設定・起動の失敗は `server.startup_failed`，MCP の実行時障害は `mcp.runtime_failed` を `error` で記録します．
HTTP の待受完了は `server.started`，開始後の HTTP サーバー障害は `server.runtime_failed` で記録します．
設定した最低レベル未満のログは出力しません．

同じ Tool 呼び出しのログには，同じ `logContextId` と `toolName` が付きます．
並行する呼び出しは別の ID になり，起動・終了など Tool の外のログにはこれらの項目を付けません．

失敗ログの `error` には，アプリが分類したエラーの種類名・数値コード・公開用メッセージ・生成時のスタックを記録します．
原因を保持する場合は，その要約も `error.externalCause` に付けます．
原因が `Error` なら名前，文字列・数値のコード，次の原因の要約を記録し，
それ以外なら値そのものではなく `valueType` に `typeof` の結果を記録します．
`null` は `valueType: 'null'` とし，原因が循環する場合は `circular: true` で打ち切ります．
原因の `message`・`stack`・その他の追加属性は，失敗分類にかかわらず記録しません．

ログを記録した位置と，エラーを生成した位置は別々の項目に記録します．

| 項目                                          | 意味・出力条件                                                                                              |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `event`・`msg`                                | 出来事の識別名と，整形したログの説明                                                                        |
| `logContextId`・`toolName`                    | Tool 呼び出しごとの UUID と Tool 名．Tool の処理内で付ける                                                  |
| `outcome`・`durationMs`                       | 成否と所要時間（ミリ秒）．Tool/API の完了ログで付ける                                                       |
| `reason`・`exitCode`                          | 終了理由と終了コード．`server.stopping` と起動引数不正時に付ける                                            |
| `source.file`・`source.line`・`source.column` | `logger` のメソッドを呼んだファイルと，1 始まりの行・列．呼び出し位置を取得できなければ `source` 全体を省略 |
| `source.function`                             | `logger` のメソッドを呼んだ関数名．関数名が不明なら空文字                                                   |
| `stack`                                       | `logger` のメソッドを呼んだ時点の呼び出し経路                                                               |
| `error.name`・`error.code`・`error.message`   | アプリが分類したエラーの種類名・数値コード・公開用メッセージ．エラーの記録時に付ける                        |
| `error.stack`                                 | エラーを作成した時点の呼び出し経路．取得できなければ省略                                                    |
| `error.externalCause`                         | 原因の要約．原因を保持する場合だけ付ける                                                                    |
| `variables`                                   | ログ本文の埋め込みや，エラーの説明に使う変数                                                                |

`source.file` は実行環境の絶対パスまたはファイル URL です．
ソースマップが利用できる場合は，元の TypeScript の位置へ対応付けます．
ビルド後の起動で `--enable-source-maps` を指定すると，スタック内の位置も TypeScript へ対応付けられます．
`npm start` と `npm run inspect` の起動コマンドには，このオプションを含めています．

`getVideoInfo` が生成する失敗応答には，`isError: true` と公開用の説明・数値コードを含むテキストを返します．
スタックや原因例外は含めません．
例えば，HTTP 403 の応答本文から割当量超過などの個別の原因を特定できない場合は，次の権限エラーを返します．

```text
Access to the YouTube API was denied. Check the server API configuration and permissions. [3009]
```

`get-video-info` の通常の失敗で返す番号と原因は次のとおりです．
`2001`〜`2005` は入力ごとの `error` の `code` として返し，`3001` 以降は要求全体の失敗として返します．
`3006` は，動画単位の項目の不正なら入力ごとの `error`，応答全体の不正なら要求全体の失敗として返します．

| 番号   | 主な原因                                                             |
| ------ | -------------------------------------------------------------------- |
| `2001` | 動画 ID に一致せず，URL としても解析できない                         |
| `2002` | URL のプロトコルが HTTP・HTTPS 以外                                  |
| `2003` | 対応していない URL ホスト                                            |
| `2004` | 対応していない URL パス，または watch URL に v パラメーターがない    |
| `2005` | URL から取り出した動画 ID が 11 文字の形式に合わない                 |
| `3001` | YouTube API 通信または HTTP 成功応答本文の読み取り中の期限切れ       |
| `3002` | YouTube API への通信失敗                                             |
| `3003` | 他の HTTP エラーに分類されない YouTube API の HTTP 非成功応答        |
| `3004` | 成功した HTTP 応答の本文読み取りまたは JSON 解析の失敗               |
| `3005` | 現在は返さない．動画を返さなかった場合は `result: null` とする       |
| `3006` | YouTube API の応答構造・値が不正，または要求外・重複の動画 ID を含む |
| `3007` | YouTube API の利用枠（quota）超過                                    |
| `3008` | YouTube API の認証失敗                                               |
| `3009` | YouTube API へのアクセス権限不足または利用設定の不備                 |
| `3010` | YouTube API のサーバー側エラー（HTTP 5xx）                           |
| `3011` | YouTube API の要求頻度制限                                           |
| `9001` | Tool 処理中の想定外のエラー                                          |

YouTube API の HTTP 非成功応答では，本文の読み取り・解析が失敗または期限切れになっても，HTTP ステータスによる分類を維持します．

`1001`・`1002` はサーバー起動時の設定エラー，`9002`・`9003` は MCP／HTTP の障害としてログに記録する番号です．
上の Tool の失敗応答とは区別します．
数値コードは v1.0.0 で確定するまで暫定とします．

`videos` の欠落，0 件または 51 件以上の配列，`video` の欠落や文字列以外の値，定義にないキーは，
`getVideoInfo` の実行前に MCP SDK が拒否します．
この場合は SDK の入力検証エラーを返し，アプリケーションのエラー番号は付けません．
要求の中止や接続切断は通常の失敗応答へ変換せず，中止を SDK へ伝えます．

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
stdio の通常の接続終了は終了コード `0`，設定・起動失敗は `1`，SIGINT は `130`，SIGTERM は `143` です．
HTTP は個別要求の終了でプロセスを終了せず，待受障害は終了コード `1` で停止します．
既に非ゼロの終了コードが設定されている場合は，その値を優先します．

内部の責務分担と，エラー生成・ログ記録 API の使い方は [実装構成とエラー・ログ API](docs/architecture.md) を参照してください．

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

ケースの説明定義，登録済みテストとの照合，一覧の生成方法は [テストとケース管理](docs/testing.md) を参照してください．

## 開発コマンド

実装の変更には [構成と内部 API](docs/architecture.md)，テストの追加・変更には [テストとケース管理](docs/testing.md) を参照してください．
依存パッケージの役割と利用箇所は，[依存パッケージ一覧](docs/dependencies.md) を参照してください．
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

`npm run format:diff` は，[差分表示スクリプト](scripts/format-diff.sh)を Bash で実行します．
差分の有無にかかわらず正常終了し，整形処理や差分表示の実行エラーでは非ゼロで終了します．

`npm run docs:build` の生成先は `docs/api/` です．
生成後，`docs/api/index.html` をブラウザーで開いて確認できます．
生成物は Git の管理対象外です．
TypeDoc の警告も失敗として扱います．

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

| エイリアス   | 対象                           | 例                          |
| ------------ | ------------------------------ | --------------------------- |
| `#src/*`     | アプリの実装                   | `#src/tools/getVideoInfo`   |
| `#lib/*`     | 共通基盤                       | `#lib/logger/index`         |
| `#test/*`    | テスト・ケース定義・テスト補助 | `#test/cases/helpers`       |
| `#scripts/*` | 開発用スクリプト               | `#scripts/test-cases/check` |

同じディレクトリと子ディレクトリへの `./` で始まる参照は，`.ts` 拡張子を付けて使用できます．
`../` で始まる import・再 export・型の参照と，動的な `import()` や `vi.mock` などへ直接指定する参照先は ESLint で禁止します．
`new URL('../../dist/src/index.js', import.meta.url)` など，ファイル位置を指定するパスはこの禁止の対象外です．

ディレクトリの責務を保つため，`lib/` から `#src/*`・`#test/*`・`#scripts/*` への参照も禁止します．
`src/` からは `#test/*`・`#scripts/*` への参照を禁止します．
静的な import・再 export・型の参照に加え，動的 import とモックの直接指定にも同じ規則を適用します．
変数へ入れた参照先や，実行時に組み立てる文字列の値までは追跡しません．

`#src`・`#lib` は開発時にソース，本番実行時に `dist/` 内の JavaScript を読み込みます．
`#test`・`#scripts` は常に TypeScript のソースを指します．
各コマンドの解決条件と配置上の注意は，[構成と内部 API](docs/architecture.md#import-と実行時の解決) を参照してください．

`eslint-config-prettier` で共有設定の整形ルールを無効にした後，
Prettier と併用できる `curly` の `all` を明示的に有効にします．
`eslint-config-prettier` 自体は整形を実行しません．

手動で修正する場合は，`npm run lint:fix` の後に `npm run format` を実行します．
検査では `npm run lint` と `npm run format:check` の両方を使います．
コミット前フックと `npm run check` にも，この役割分担を組み込んでいます．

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
