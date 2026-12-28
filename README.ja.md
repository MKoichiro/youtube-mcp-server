# youtube-mcp-server

[English](./README.md) · 日本語

AI クライアントから YouTube の公開動画・チャンネル・再生リストを検索できる MCP サーバーです．
動画の情報，時刻付き字幕，再生リストの内容も取得できます．
たとえば「勉強用の再生リストから動画を 2 本選び，お湯の温度について話している箇所を時刻付きで教えて」と頼めます．
クライアントはリストから動画 ID を取り出し，動画情報と既存の字幕を使って回答できます．

## 機能

v1.9.0 では，[`list-video-subtitles`][subtitle-list] が加わり，計 26 本の Tool を使えます．
字幕本文をダウンロードせずに，字幕の言語・種類・取得可否を一覧できます．
[`get-video-transcript`][transcript] では，`languages` で言語の希望順を，`subtitleType` で投稿者字幕か自動生成字幕かを指定できます．
たとえば英語の自動生成字幕と日本語の投稿者字幕がある動画なら，それぞれの字幕を取得して同じ場面の発言を読み比べられます．
どちらの Tool も Google 連携は不要です．

「京都の散歩動画を配信するチャンネルを探して，すでに登録しているか教えて」と頼むこともできます．
クライアントは [`search-youtube`][public-search] で見つけたチャンネルの `id` を集めます．
その一覧を [`get-channel-info`][channel-info] の `channels` に渡すと，Google 連携前でも公開情報を比較できます．

Google 連携後は，`get-my-channel-info` で使用中のチャンネルの詳細を，`list-my-subscriptions` で登録先を調べられます．
[`check-my-subscriptions`][subscription-checks] の `channels` にも同じ ID の一覧を渡せます．
登録先の一覧を取得せずに，候補ごとの登録状況を確認できます．

使う Tool と追加した版が「―」の行は，まだ実装していない機能です（[開発を支援](#開発を支援)）．

| したいこと                                                                            | 使う Tool                     | Google 連携                                          | 追加した版                                               |
| ------------------------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------- | -------------------------------------------------------- |
| 公開動画・チャンネル・再生リストを検索する                                            | `search-youtube`              | 不要                                                 | v1.6.0                                                   |
| 公開動画のタイトル・説明・長さなどを調べる                                            | `get-video-info`              | 不要                                                 | v1.0.0                                                   |
| 公開動画の字幕の言語・種類・取得可否を調べる                                          | `list-video-subtitles`        | 不要                                                 | v1.9.0                                                   |
| 言語と種類を選んで公開動画の字幕を発言時刻と一緒に読む                                | `get-video-transcript`        | 不要                                                 | v1.0.0．言語と種類の指定は v1.9.0                        |
| 公開動画の映像と音声について Gemini に質問する                                        | `analyze-video`               | 不要．Gemini API キーが必要                          | v1.4.0                                                   |
| 動画またはチャンネルの公開済み親コメントを読む                                        | `list-comment-threads`        | 閲覧に使うチャンネルの `youtube.force-ssl`           | v1.3.0                                                   |
| 親コメントに付いた公開済みの返信を読む                                                | `list-comment-replies`        | 閲覧に使うチャンネルの `youtube.force-ssl`           | v1.3.0                                                   |
| 指定したチャンネルの公開詳細を比較する                                                | `get-channel-info`            | 不要                                                 | v1.8.0                                                   |
| 使用中のチャンネルの詳細を調べる                                                      | `get-my-channel-info`         | 読み取り                                             | v1.8.0                                                   |
| 使用中のチャンネルの登録先を一覧する                                                  | `list-my-subscriptions`       | 読み取り                                             | v1.8.0                                                   |
| 指定した相手への登録状況を確認する                                                    | `check-my-subscriptions`      | 読み取り                                             | v1.8.0                                                   |
| 連携済みチャンネルと使用中の投稿名義を確認する                                        | `list-connected-channels`     | 未連携なら空の一覧                                   | v1.7.0                                                   |
| 動画に親コメントを投稿する                                                            | `post-comment`                | 投稿名義の `youtube.force-ssl`                       | v1.7.0                                                   |
| 親コメントに返信する                                                                  | `reply-to-comment`            | 投稿名義の `youtube.force-ssl`                       | v1.7.0                                                   |
| 自分の親コメントまたは返信の本文を編集する                                            | `update-comment`              | 投稿名義の `youtube.force-ssl`                       | v1.7.0                                                   |
| 自分の親コメントまたは返信を削除する                                                  | `delete-comment`              | 投稿名義の `youtube.force-ssl`                       | v1.7.0                                                   |
| チャンネルの公開再生リストを探す                                                      | `list-channel-playlists`      | 不要                                                 | v1.2.0                                                   |
| 自分のチャンネルが所有するリストを非公開分も含めて探す                                | `list-my-playlists`           | 読み取り                                             | v1.0.0                                                   |
| リストの動画を収録順に読む，特定の動画の収録分をすべて探す                            | `list-playlist-items`         | API キーで読めるリストは不要．非公開リストは読み取り | v1.0.0．連携なしの読み取りは v1.1.0，動画の検索は v1.2.0 |
| 自分の「高く評価した動画」を読む                                                      | `list-my-liked-videos`        | 読み取り                                             | v1.1.0                                                   |
| 自分のチャンネルにリストを作る                                                        | `create-playlist`             | 書き込み                                             | v1.1.0                                                   |
| 自分のリストや「高く評価した動画」に動画を追加する                                    | `add-videos-to-playlist`      | 書き込み                                             | v1.1.0                                                   |
| 自分の手動順の再生リストで選んだ収録項目を移動する                                    | `move-playlist-item`          | リストを所有するチャンネルの `youtube.force-ssl`     | v1.3.0                                                   |
| 自分が作成したリストから選んだ収録分を外す                                            | `remove-videos-from-playlist` | 書き込み                                             | v1.2.0                                                   |
| 自分が作成したリストの原文・訳・公開範囲を編集する                                    | `update-playlist`             | 書き込み                                             | v1.2.0                                                   |
| 自分が作成したリストを削除する                                                        | `delete-playlist`             | 書き込み                                             | v1.2.0                                                   |
| 手元の動画を自分の YouTube チャンネルにアップロードする                               | ―                             | ―                                                    | ―                                                        |
| 自分の YouTube ライブラリに保存した，他の作成者の公開再生リストを一覧する             | ―                             | ―                                                    | ―                                                        |
| 他の作成者の公開再生リストを自分の YouTube ライブラリに保存する，または保存を解除する | ―                             | ―                                                    | ―                                                        |
| Google アカウントとの初回連携の手順を減らす                                           | ―                             | ―                                                    | ―                                                        |

公開動画でも，コメントの取得と書き込みには，使用するチャンネルで YouTube の読み書き権限（`youtube.force-ssl`）が必要です．
収録項目を移動するときは，リストを所有するチャンネルで同じ権限を付与してください．

- **コメントと返信を読む**．
  `list-comment-threads` の `video` に動画 URL，または `channel` にチャンネルを指定します．
  取得した親の `parentCommentId` を `list-comment-replies` に渡すと，その返信を読めます．
  続きを読むには，同じ Tool に `cursor` だけを渡します．
  値には，その一覧が返した `nextCursor` を使います．
  `nextCursor` が `null` なら最終ページです．
- **確認した名義で返信する**．
  [`list-connected-channels`][comment-actions] で使用中の名義を調べ，親コメント一覧の同じ行から `videoId`，`threadId`，`parentCommentId` を取得します．
  動画・宛先・名義・返信本文を利用者が確認して同意したら，`reply-to-comment` で返信します．
  名義を変えるときは，サーバーを動かす端末の `auth use` で切り替え，一覧を取り直します．
  公開保留中の返信や結果が `unconfirmed` の操作は，自動で再送しないでください．
- **同じ動画の収録分を 1 件だけ移動する**．
  自分が所有する手動順の再生リストを `list-playlist-items` の `playlist` と `match` で検索します．
  選んだ行の `playlistItemId`，同じ `playlist`，1 始まりの移動先 `playlistPosition` を `move-playlist-item` に渡します．
  `unconfirmed` が返ったら，一覧を読み直し，同じ収録項目 ID の現在位置を確認してから再試行を判断します．

[親コメント][parent-comments]・[返信][comment-replies]・[収録項目の移動][playlist-item-moves] のガイドで，それぞれの入出力例を確認できます．
権限の設定は [Google 連携][release-connections-ja]，呼び出しに失敗した場合は [エラー番号と対処][release-errors-ja] を参照してください．

[subtitle-list]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/ja/tools.md#list-video-subtitles
[transcript]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/ja/tools.md#get-video-transcript
[channel-info]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/ja/tools.md#get-channel-info
[subscription-checks]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/ja/tools.md#check-my-subscriptions
[comment-actions]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/ja/tools.md#list-connected-channels
[public-search]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/ja/tools.md#search-youtube
[parent-comments]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/ja/tools.md#list-comment-threads
[comment-replies]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/ja/tools.md#list-comment-replies
[playlist-item-moves]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/ja/tools.md#move-playlist-item

### 開発を支援

YouTube MCP Server が役に立ったら，[Ko-fi で開発を応援](https://ko-fi.com/birdatnemo)していただけるとうれしいです．
表で使う Tool と追加した版が「―」の機能は，ご支援が集まれば実装を検討します．

## npm 配布版を npx で登録する場合

### 1. API キーを準備する

サーバーを動かす環境に Node.js 24 系または 26 以降と npm が必要です．
Windows で起動する場合は Windows の端末で，WSL2 なら WSL2 内の端末で `node --version` と `npm --version` を確認します．

Google Cloud でプロジェクトを選び，YouTube Data API v3 を有効にして，そのプロジェクトの API キーを作成します．
このキーはサーバーの起動に使います．
このキーがあれば，Google 連携なしで公開動画・チャンネル・再生リストの検索や，チャンネルの公開情報，動画情報，字幕の取得ができます．
[Google の YouTube Data API 設定手順][youtube-api]

### 2. MCP クライアントに登録する

クライアントのローカル MCP サーバー設定で `stdio`（標準入出力）を選びます．
登録名は `youtube` とし，コマンドと引数はサーバーを起動する環境に合わせて指定します．

| 環境           | コマンド  | 引数（左から 1 項目ずつ）                                             |
| -------------- | --------- | --------------------------------------------------------------------- |
| Windows        | `cmd.exe` | `/d`，`/c`，`npx.cmd`，`-y`，`@bird-at-nemo/youtube-mcp-server@1.9.0` |
| WSL2（Ubuntu） | `npx`     | `-y`，`@bird-at-nemo/youtube-mcp-server@1.9.0`                        |

どちらもサーバー用の環境変数 `YOUTUBE_API_KEY` に，先ほど作成したキーを設定します．
`mcpServers` 形式の設定ファイルを使う場合は，次の WSL2 用の例の `replace_with_your_api_key` を置き換えてください．
Windows では，同じ例の `command` と `args` を表の Windows の値に置き換えます．

```json
{
  "mcpServers": {
    "youtube": {
      "command": "npx",
      "args": ["-y", "@bird-at-nemo/youtube-mcp-server@1.9.0"],
      "env": { "YOUTUBE_API_KEY": "replace_with_your_api_key" }
    }
  }
}
```

`npx` は指定版のパッケージを初回に取得して起動し，`-y` は取得時の確認を省きます．
Windows の `/d` はコマンドプロンプトの自動実行設定を無効にし，`/c` は後続のコマンドを実行して終了します．
設定を保存して接続すると，Google 連携前でも npm 配布版 v1.9.0 の 26 本の Tool が表示されます．
起動時に `1001` が出たら，クライアントのサーバー用環境変数に API キーが設定されているかを確認してください．

### 3. 公開動画のタイトルを取得する

クライアントに「`https://youtu.be/dQw4w9WgXcQ` のタイトルを YouTube の Tool で調べて」と頼んでください．
Tool を直接呼べる画面では，`get-video-info` に次の JSON を渡します．
動画が 1 本でも `videos` は配列です．

```json
{ "videos": [{ "video": "dQw4w9WgXcQ" }] }
```

取得できると，返った配列の先頭要素の `result.title` が動画のタイトルです．
MCP の生の応答を確認する場合は，`content[0].text` を JSON として読むと同じ配列を得られます．

利用できる字幕を調べるには，`list-video-subtitles` に `{ "video": "dQw4w9WgXcQ" }` を渡します．
一覧を調べずに，同じ入力を `get-video-transcript` に直接渡して字幕を読むこともできます．
初回は字幕取得用の `yt-dlp` を準備するため，GitHub Releases への接続とキャッシュへの書き込み・実行権限が必要です．
対象の字幕があれば，最初のページに字幕本文と時刻が入ります．

## 自分の再生リストを読む（任意）

自分が所有する再生リストを一覧するときは，サーバーと同じ OS・ユーザーの端末で Google と連携します．
Windows と WSL2 の両方から使う場合は，それぞれの環境で登録してください．

1. Google Cloud で OAuth 同意画面を設定します．
   外部向けでテスト中の場合は，自分の Google アカウントをテストユーザーに追加します．
   アプリの種類に「デスクトップ アプリ」を選んで OAuth クライアントを作成し，設定 JSON を自分だけが読める場所に保存します．
   [Google の同意画面の設定][google-consent]・[デスクトップアプリ用の設定手順][google-desktop]
2. Windows では，ログイン中のユーザーの暗号化機能 DPAPI が登録を保護します．
   WSL2 では，ユーザーの D-Bus セッションに Secret Service の既定の保管庫を用意して解錠します．
   WSL2 では `/usr/bin/busctl`，`/usr/bin/flock`，`/usr/bin/python3` の `dbus` モジュールを使用します．
3. 使っている環境の例に合わせて，端末で初回ログインを実行します．
   `--client-file` の後ろは保存した設定 JSON のパスです．

Windows（PowerShell）で初回連携する例です．

```text
npx.cmd -y '@bird-at-nemo/youtube-mcp-server@1.9.0' auth login --client-file 'C:\path\to\desktop-client.json'
```

WSL2（Bash）で初回連携する例です．

```bash
npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0' auth login --client-file '/path/to/desktop-client.json'
```

端末に表示された URL を同じ PC のブラウザーで開き，対象のチャンネルを選び，YouTube の読み書き権限に同意します．
端末にチャンネル ID が表示されたら，最初の登録は完了です．
元の MCP 接続で `list-my-playlists` に `{}` を渡すと，使用中のチャンネルのリストが `playlists` に返ります．
リストが 0 件なら `playlists` は空の配列です．
リストがあれば，その `playlistId` を `list-playlist-items` の `playlist` に渡すと，収録動画を順に読めます．

## 動画の映像と音声を解析する（任意）

`analyze-video` は，公開動画の指定した区間と質問を Gemini に送り，回答と根拠の場面を時刻付きで返します．
講義で示された図や，実演中の画面操作など，映像を見ないと答えられない質問に使います．
話している内容や動画の情報で答えられる質問には，Gemini の費用がかからない `get-video-transcript` や `get-video-info` を使ってください．

使うには，Google AI Studio で Gemini API キーを作成し，YouTube の API キーと同じくサーバー用の環境変数に設定します．

| 環境変数                     | 設定                       | 意味                                                                                                            |
| ---------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `YOUTUBE_MCP_GEMINI_API_KEY` | `analyze-video` を使う場合 | Gemini API キー．未設定でもサーバーは起動し，`analyze-video` だけがエラー `3401` を返す                         |
| `YOUTUBE_MCP_GEMINI_MODEL`   | 任意                       | 使うモデル．省略時は `gemini-4-hydrogen`．費用や応答時間を優先する場合は `gemini-3.5-flash-lite` などを指定する |

1 回に解析できる長さには上限があり，既定の設定では 900 秒です．
長い動画は，返った `analyzedRange.endSeconds` を次の `startSeconds` に渡して続きを解析します．
入力・出力の例は [Tool リファレンス](docs/guides/ja/tools.md#analyze-video)，失敗したときの対処は [エラー番号と対処](docs/guides/ja/errors.md) を参照してください．

### 費用と利用枠

- 費用は，キーを発行した利用者自身の Gemini アカウントに請求されます．
- 無料枠のキーで送った内容（動画の URL と区間，質問など）は，Google の製品改善に使われます．
  有料枠では使われません（2026 年 12 月 8 日に [Gemini API の料金ページ][gemini-pricing] で確認）．
- 時間切れ（`3407`）や中止の後も，その要求の費用が請求されることがあります．
- 既定の設定で 900 秒を解析すると，入力は約 95,000 トークンでした（2026 年 12 月 11 日の実測）．
  確認日の価格（`gemini-4-hydrogen` の入力は 100 万トークンあたり $1.50）では，入力だけで 1 回約 $0.14 です．
  回答の出力にも費用がかかり，`gemini-3.5-flash-lite` の入力の単価は `gemini-4-hydrogen` の 5 分の 1 です．
- 長い動画の続きを間をおかずに呼ぶと，1 分あたりの要求の上限に達して `3404` になることがあります．
  その場合は 1 分ほど待ってから呼び直します．
  無料枠では，`gemini-4-hydrogen` は 1 日 20 回までという上限もありました（2026 年 12 月 11 日）．

[gemini-pricing]: https://ai.google.dev/gemini-api/docs/pricing

## 利用者向けガイド

以下のリンクから，v1.9.0 公開版のガイドを読めます．

- [Tool リファレンス][release-tools-ja] — 全 26 本の使い方と，字幕の選択，チャンネル詳細の取得，登録確認，コメント操作，収録項目の移動の例．
- [エラー番号と対処][release-errors-ja] — 途中まで処理した結果の読み方と，再試行前に変更内容を確かめる方法．
- [Windows・WSL2 での接続と Google 連携][release-connections-ja] — クライアントの接続と，読み取り・書き込みに必要なチャンネル連携．

過去のガイドは [v1.8.0 版][guides-v1-8]，[v1.7.0 版][guides-v1-7]，[v1.6.0 版][guides-v1-6]，[v1.4.0 版][guides-v1-4]，
[v1.3.0 版][guides-v1-3]，[v1.2.0 版][guides-v1-2]，[v1.1.0 版][guides-v1-1]，[v1.0.0 版][guides-v1-0] を参照してください．
[GitHub Pages の文書][pages] は `main` ブランチに対応します．

日英両方の README と，各言語のガイド 3 本を npm パッケージにも同梱しています．
同梱のガイドを手元で読むには，空の作業用ディレクトリで次のコマンドを実行してください．
Windows の PowerShell では，先頭の `npm` を `npm.cmd` に置き換えます．

```bash
npm pack '@bird-at-nemo/youtube-mcp-server@1.9.0'
tar -xf bird-at-nemo-youtube-mcp-server-1.9.0.tgz
```

`npm pack` は指定版の配布ファイルをダウンロードします．
`tar -xf` の `-x` は展開，`-f` は展開するファイルの指定です．
展開後は `package/README.ja.md` を Markdown ビューアーで開くと，同梱のガイドをオフラインで読めます．
[Tool リファレンス](docs/guides/ja/tools.md)・[エラー番号と対処](docs/guides/ja/errors.md)・[接続ガイド](docs/guides/ja/connections.md) を参照してください．
英語で読む場合は `package/README.md` を開いてください．
各ガイドを直接開く場合は `package/docs/guides/ja/` にあります．

### Streamable HTTP で起動する場合

HTTP で使う場合は，`YOUTUBE_API_KEY` を設定した端末で次のコマンドを実行し，サーバーを先に起動します．
Windows の PowerShell では，先頭の `npx` を `npx.cmd` に置き換えます．

```bash
npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0' --transport http
```

`--transport http` が Streamable HTTP を選ぶ指定です．
クライアントには Streamable HTTP の接続先として `http://127.0.0.1:3000/mcp` を指定します．
ポートや許可するホスト名を変更する手順は，接続ガイドの [ポートや接続元を変更するとき](docs/guides/ja/connections.md#ポートや接続元を変更するとき) を参照してください．

HTTP 要求本文の上限は 4 MiB，ヘッダーの上限は 16 KiB です．
ヘッダーの受信期限は 60 秒，要求全体の受信期限は 300 秒，応答後に接続を維持する待機時間は 5 秒です．

[guides-v1-0]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.0.0/docs/guides/ja
[guides-v1-1]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.1.0/docs/guides/ja
[release-tools-ja]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/ja/tools.md
[release-errors-ja]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/ja/errors.md
[release-connections-ja]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.9.0/docs/guides/ja/connections.md
[guides-v1-8]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.8.0/docs/guides/ja
[guides-v1-7]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.7.0/docs/guides/ja
[guides-v1-6]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.6.0/docs/guides/ja
[guides-v1-4]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.4.0/docs/guides/ja
[guides-v1-3]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.3.0/docs/guides/ja
[guides-v1-2]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.2.0/docs/guides/ja
[pages]: https://mkoichiro.github.io/youtube-mcp-server/
[youtube-api]: https://developers.google.com/youtube/data/getting-started
[google-consent]: https://developers.google.com/workspace/guides/configure-oauth-consent
[google-desktop]: https://developers.google.com/identity/protocols/oauth2/native-app

## 再生リストの Tool を使う

v1.9.0 で `auth login` を実行すると，YouTube の読み書き権限（`youtube.force-ssl`）を求めます．
v1.0.0 の読み取り専用の連携が有効な間は，再生リストとその収録項目を引き続き取得できます．
以前に付与した `youtube.force-ssl` が有効なら，同じ連携でコメントの取得・書き込みや収録項目の移動もできます．
書き込み権限を追加するには，`npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0' auth login` を実行し，同じチャンネルを選んで同意します．
Windows の PowerShell では `npx.cmd` を使います．

公開再生リストを読むには，`list-playlist-items` の `playlist` にリストの ID または URL を渡します．
サーバーは最初のページを API キーで取得します．
YouTube が収録項目へのアクセス拒否またはリストの未検出を返した場合は，選択中のチャンネルで同じページを 1 回だけ読み直します．
Google 連携が必要な場合は，エラー `3201` に表示されるログインコマンドを実行してください．
API キーの不正や利用枠の超過では，該当するエラーを返します．
続きは，前の応答の `nextCursor` だけを `cursor` に渡します．
後続のページも最初に取得できたページと同じ認証方法を使うため，チャンネルの認可で読んだ場合は同じチャンネルを選択しておいてください．

v1.2.0 以降，`list-playlist-items` の各行には `playlistItemId` と `playlistPosition` が含まれます．
`playlistItemId` は動画をリストに追加した 1 回分を識別し，`playlistPosition` はリスト全体の先頭を 1 とする位置です．
通常一覧では，YouTube から値を取得できなかった項目は `null` になります．
`list-my-liked-videos` の各行には `videoId` と `title` が入ります．

特定の動画の収録分を 1 回で取得するには，`list-playlist-items` に `playlist` と `match` を渡します．
`playlist` には対象リストの ID または URL を，`match` には 1〜10 件の動画 ID または URL を指定し，`pageSize` と `cursor` は省略します．

```json
{ "playlist": "PLstudy", "match": ["AAAAAAAAAAA", "https://youtu.be/BBBBBBBBBBB"] }
```

同じ動画が複数回追加されている場合も，該当する収録分が 1 行ずつリスト上の位置順に返ります．
各行の `playlistItemId`・`playlistPosition`・`videoId` には値が入り，`title` は `null` の場合があります．
検索に成功すると `nextCursor` は常に `null` で，`inputErrors` には動画を特定できなかった入力が入ります．
各要素には元の文字列 `input` と，`code`・`message` を持つ `error` が入ります．
動画入力がすべて有効なら，一致する収録分が 0 件でも `inputErrors` は空配列です．

たとえば同じ動画が 2 件見つかり，2 回目だけを外したい場合は，該当する行の `playlistItemId` を選びます．
次の例の `second-entry-id` をその ID に置き換え，`remove-videos-from-playlist` に渡します．

```json
{ "playlist": "PLstudy", "playlistItemIds": ["second-entry-id"] }
```

1 回目の収録分と YouTube 上の元動画は残ります．
途中で処理が止まった場合は `items` と `stopReason` を確認し，同じリストをもう一度検索して残った収録分を確かめます．

`list-channel-playlists` にチャンネル ID・ハンドル・チャンネル URL のいずれかを渡すと，サーバーの API キーで公開リストを取得できます．
選択中のチャンネルに書き込み権限があれば，そのチャンネルが作成したリストを整理できます．
`remove-videos-from-playlist` は選んだ `playlistItemId` の収録分を外し，`update-playlist` はリストの原文・訳・公開範囲を編集し，
`delete-playlist` はリスト全体を削除します．

`update-playlist` で原文のタイトルや説明を編集するときは，`targetLanguage` を省略します．
例えば `{"playlist":"PLstudy","targetLanguage":"ja","description":""}` は，登録済みの日本語訳の説明だけを消します．
訳を追加するときはその訳のタイトルを指定し，原文の言語が未設定なら `originalLanguage` も指定します．
登録済みの訳を原文にするには，リスト ID を `playlist` に，その訳の言語タグを `originalLanguage` に指定します．
旧原文のタイトルと説明は，元の言語の訳として残ります．

連携後は，たとえば次の手順で高評価の動画を 2 本選び，新しいリストに保存できます．

1. `list-my-liked-videos` に `{}` を渡し，返った `items` の中から `videoId` がある項目を 2 本選びます．
2. `create-playlist` に `title` を渡します．
   公開範囲を省略すると非公開になり，作成に成功すると `playlistId` と `playlistUrl` が返ります．
3. `add-videos-to-playlist` の `playlist` にその `playlistId` を，`videos` に選んだ動画 ID 2 本の配列を渡します．
   1 回に指定できる動画は 1〜10 本です．
   各動画の結果は `items` で，処理全体が止まった理由は `stopReason` で確認できます．

## 開発

リポジトリで開発する場合は，ルートで `npm ci` を実行して依存パッケージを導入します．
`npm run build` の後は，リポジトリのルートで `node dist/src/index.js` に上と同じ引数を渡して，手元のビルドを試せます．
`npm run check` で型検査，テスト，文書生成を含む全体検査を実行できます．
`npm run docs:build` は，利用者向けガイド，開発資料，内部 API をまとめた HTML を `docs/api/` に生成します．
入口は `docs/api/index.html` です．

開発資料は，リポジトリと生成した HTML のどちらでも日本語と英語で読めます．
GitHub では，[v1.9.0 の日本語版][github-dev-docs] と [v1.0.0 時点の開発資料][github-dev-docs-v1] を参照できます．

| 文書                                                      | 内容                                                 |
| --------------------------------------------------------- | ---------------------------------------------------- |
| [開発手順](docs/development/ja/workflow.md)               | テスト，開発コマンド，コードの規約，コミット時の検査 |
| [構成と内部 API](docs/development/ja/architecture.md)     | 責務分担と，エラー生成・ログ記録の API               |
| [テストとケース管理](docs/development/ja/testing.md)      | ケースの定義，ID の照合，一覧の生成                  |
| [依存パッケージ一覧](docs/development/ja/dependencies.md) | 直接依存の用途と更新時の確認事項                     |
| [ログの仕様](docs/development/ja/logging.md)              | イベント，出力項目，伏字，終了時の扱い               |

[github-dev-docs]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.9.0/docs/development/ja
[github-dev-docs-v1]: https://github.com/MKoichiro/youtube-mcp-server/tree/v1.0.0/docs

## ライセンス

YouTube MCP Server 本体は [MIT License](LICENSE) で配布します．

### 字幕取得用の yt-dlp

字幕機能は，npm パッケージとは別に，利用者の環境で `yt-dlp` の公式実行ファイル（固定版 `2026.10.26`）を GitHub Releases から取得します．
`yt-dlp` 自体のソースコードには `Unlicense` が適用されます．
第三者のコードを含む公式実行ファイル全体には `GPL-3.0-or-later`（GNU GPL 第 3 版以降）が適用されます．
詳細は [公式のライセンス説明][yt-dlp-license] と [同梱部品のライセンス一覧][yt-dlp-third-party-licenses] を参照してください．

[yt-dlp-license]: https://github.com/yt-dlp/yt-dlp/blob/2026.10.26/README.md#licensing
[yt-dlp-third-party-licenses]: https://github.com/yt-dlp/yt-dlp/blob/2026.10.26/THIRD_PARTY_LICENSES.txt
