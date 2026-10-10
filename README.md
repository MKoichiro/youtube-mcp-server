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

| フィールド           | 内容                                                    |
| -------------------- | ------------------------------------------------------- |
| `videoId`            | 動画 ID                                                 |
| `title`              | タイトル                                                |
| `channelId`          | チャンネル ID                                           |
| `channelTitle`       | チャンネル名                                            |
| `description`        | 説明文                                                  |
| `publishedDate`      | 公開日時を表す ISO 8601 形式の文字列                    |
| `durationSeconds`    | 動画時間の総秒数                                        |
| `thumbnails`         | サムネイル情報の配列．各要素は `url`，`width`，`height` |
| `normalizedVideoUrl` | 動画 ID から生成した標準形式の YouTube 動画 URL         |

動画 ID は必須です．
タイトルなどの取得できない値は `null`，サムネイルがない場合は空配列 `[]` として返します．
サムネイルの幅・高さが取得できない場合も，その値は `null` になります．
説明文は全文，サムネイルは取得できた候補をすべて返します．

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
`npm run check` は型・lint・整形を確認した後，ビルドと全テストを実行します．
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
node --env-file=.env --enable-source-maps dist/index.js
```

`--env-file` は環境変数をファイルから読み込み，`--enable-source-maps` はエラー位置を元の TypeScript に対応づけます．
このサーバーは MCP クライアントとの stdio 通信を待つため，単独起動しても対話用の画面やプロンプトは表示しません．
`stdout` は MCP 通信に，`stderr` はエラーログに使用します．

`npm start` と `npm run dev` は `.env` を自動では読み込みません．
これらを使う場合は，起動元の環境変数に `YOUTUBE_API_KEY` を設定してください．

## テスト

単体・結合・E2E テストを実行します．

```bash
npm test
```

| 種類 | 配置                | 確認する範囲                                                        |
| ---- | ------------------- | ------------------------------------------------------------------- |
| 単体 | `test/unit/`        | 各関数の正常系・異常系                                              |
| 結合 | `test/integration/` | Tool の処理から正規化・取得・解析・応答生成までの連携               |
| E2E  | `test/e2e/`         | 別プロセスのサーバー起動，stdio 接続，Tool の公開・実行，起動エラー |

自動テストでは YouTube API の応答をテスト用データへ置き換えます．
E2E ではビルド済みの `dist/index.js` を起動し，MCP クライアントから実際に通信します．
実際の YouTube API との疎通は，Inspector による確認で補います．

E2E だけを実行する場合は `npm run test:e2e`，単体・結合テストを変更監視付きで実行する場合は `npm run test:watch` を使います．
`npm test` と `npm run test:e2e` は，テスト前にサーバーをビルドします．

## 開発コマンド

| コマンド               | 用途                                             |
| ---------------------- | ------------------------------------------------ |
| `npm run dev`          | TypeScript を変更監視付きで実行．終了は `Ctrl+C` |
| `npm run typecheck`    | JavaScript を生成せず型チェック                  |
| `npm run lint`         | ESLint の検査                                    |
| `npm run lint:fix`     | ESLint で自動修正できる問題を修正                |
| `npm run format`       | Prettier で整形                                  |
| `npm run format:check` | 整形済みか確認                                   |
| `npm run format:diff`  | 整形した場合の差分を，ファイルを変更せず表示     |
| `npm test`             | ビルド後，単体・結合・E2E テストを実行           |
| `npm run test:e2e`     | ビルド後，E2E テストのみ実行                     |
| `npm run test:watch`   | 単体・結合テストを変更監視付きで実行             |
| `npm run clean`        | `dist` を削除                                    |
| `npm run build`        | 古い `dist` を削除し，実行用 JavaScript を生成   |
| `npm start`            | `dist/index.js` を実行                           |
| `npm run inspect`      | ビルド後，MCP Inspector を起動                   |
| `npm run check`        | 型・lint・整形の確認，ビルド，全テストを実行     |
| `npm run docs:build`   | TypeDoc で API ドキュメントを生成・更新          |

`npm run docs:build` の生成先は `docs/api/` です．
生成後，`docs/api/index.html` をブラウザーで開いて確認できます．
生成物は Git の管理対象外です．

## コミットと CI

コミット直前に，ステージ済みのコードへ ESLint と Prettier を実行します．
README などの Markdown や設定ファイルには，Prettier を実行します．
`main` への push と `main` 向け Pull Request では，GitHub Actions が `npm ci` と `npm run check` を実行します．
コードを変更した場合は，コミット前にも `npm run check` で全体を確認してください．
