# 実装構成とエラー・ログ API

[English](../architecture.md)

この文書は，機能を追加・修正する開発者向けに，基盤とアプリの分担，結果型，エラー生成，ログ記録の使い方を説明します．
現在の実装を対象とし，将来機能の設計案は含めません．
導入・起動手順は [README](../../../README.ja.md)，Tool のエラー応答の読み方は [エラー番号と対処](../../guides/ja/errors.md) を参照してください．
出力されたログの読み方は [ログの仕様](./logging.md) を参照してください．
ファイルパスはリポジトリルートからの相対パスです．
コード例では，リポジトリ内の各ソースファイルから使える import エイリアスを使用します．

## ディレクトリと処理の分担

再利用する基盤をルート直下の `lib/`，アプリ固有の定義・処理を `src/` に置きます．
`src/` が `lib/` を利用し，`lib/` は `src/` を import しません．
基盤は設定・定義を引数で受け取るため，YouTube のエラー名や環境変数名を持ちません．
一つの npm パッケージとして管理し，`#lib`・`#src` の import エイリアスで基盤とアプリを参照します．

設定は担当する機能の近くへ置きます．
YouTube と Gemini の API キー，Gemini のモデル名，HTTP の環境設定は `src/config.ts`，ログの環境設定は `src/logging/config.ts` に置きます．
終了理由ごとの既定コード，終了コードの決定と 1 秒の共通終了期限は `src/runtime/processShutdown.ts` が管理します．
`runApplication` は設定とクライアントを用意し，シグナルの登録と接続方式ごとの起動を担当します．
`src/formatValidationIssues.ts` は，Zod の問題一覧をアプリの表示用パスと詳細の形式へ接続する処理です．

| ファイル                                                   | 担当                                                                    |
| ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| `lib/message.ts`                                           | 名前付き変数の展開と，共通型 `MessageParams`                            |
| `lib/result/index.ts`                                      | 汎用の `Result<T, E>` と，既存の成功値・失敗値を包む関数                |
| `lib/errors/createAppErrorClass.ts`                        | エラー定義を受け，本文・原因・生成位置を保持するクラスを生成            |
| `lib/logger/index.ts`・`types.ts`                          | ログレベル一覧からのメソッド生成，型，呼び出し位置・スタックの取得      |
| `lib/logger/loggerManager.ts`                              | Pino と stderr の初期化・終了管理，伏字処理の接続                       |
| `lib/logger/redactLogLine.ts`                              | JSON の文字列値に含まれる指定値の伏字化                                 |
| `lib/logger/summarizeCause.ts`                             | 原因を名前・コード・値の種類に限定して要約                              |
| `lib/text/truncateText.ts`                                 | 文字列を書記素クラスタ単位で切り詰める                                  |
| `src/logging/config.ts`                                    | レベル一覧，Zod による環境設定の検証，サーバー情報と出力設定            |
| `src/logging/index.ts`                                     | 共有ロガーの組立て，Tool の非同期コンテキストの管理・受け渡し           |
| `src/logging/formatRecord.ts`                              | ログ本文と出力項目の選別・整形                                          |
| `src/errors/errorConfigs.ts`                               | エラー分類ごとの番号・推奨ログレベル・テンプレートと名前の定数          |
| `src/errors/index.ts`                                      | アプリ用の `AppError` と分類別の生成引数型，エラー名の定数・型を公開    |
| `src/result/index.ts`                                      | アプリ用の `Result<T>` と `success`・`failure` を公開                   |
| `src/formatValidationIssues.ts`                            | Zod の問題を，表示用のパスと説明の一覧へ変換                            |
| `src/serverInfo.ts`                                        | MCP とログが共有するサーバー名とバージョン                              |
| `src/videoId.ts`                                           | 動画 URL・ID の検証と正規化，入力と API 応答で共有する ID の正規表現    |
| `src/tools/registerTools.ts`                               | 全 Tool の登録，全 Tool で共有する `runTool` と終了待ちの関数の作成     |
| `src/tools/runTool.ts`                                     | Tool の一回の実行の中止の確認，ログ，MCP 応答への変換，実行中の追跡     |
| `src/tools/getVideoInfo/registerGetVideoInfo.ts`           | get-video-info の定義と，共有する `runTool` を使った登録                |
| `src/tools/getVideoInfo/handleGetVideoInfo.ts`             | 入力ごとの正規化，一括取得，結果の組立てと `Result` での返却            |
| `src/tools/getVideoInfo/schema/inputSchema.ts`             | 入力スキーマ，件数の上下限，オプションの既定値，入力の型                |
| `src/tools/getVideoInfo/schema/structuredContentSchema.ts` | 動画情報と結果の配列の出力スキーマ，`VideoInfo`・`VideoResultItem` 型   |
| `src/tools/getVideoInfo/resolveVideoOptions.ts`            | 個別設定・共通設定・既定値から，一つの入力の設定を確定                  |
| `src/tools/getVideoInfo/createVideosRequest.ts`            | 動画 ID と確定済みの設定から，一回の取得条件 `VideosRequest` を作成     |
| `src/tools/getVideoInfo/buildVideoResultItems.ts`          | 入力の順序・件数・重複を保った結果の配列を組み立てる                    |
| `src/tools/getVideoInfo/projectVideoInfo.ts`               | 内部の動画情報へ入力の設定を適用し，公開する動画情報を作成              |
| `src/youtubeDataApi/createYoutubeClient.ts`                | API キーを設定した SDK クライアントの生成                               |
| `src/youtubeDataApi/videoInfo/fetchVideos.ts`              | `videos.list` の一回の取得と応答の検証，項目が不正な動画の記録          |
| `src/youtubeDataApi/videoInfo/createVideosListParams.ts`   | 動画 ID と希望言語から `videos.list` のパラメーターを作成               |
| `src/youtubeDataApi/requestYoutubeApi.ts`                  | メソッド共通の一回の API 要求，期限と中止の管理，本文の読取りと後始末   |
| `src/youtubeDataApi/mapYoutubeApiError.ts`                 | HTTP 非成功応答を公開用のエラーへ分類                                   |
| `src/youtubeDataApi/videoInfo/videosResponseSchema.ts`     | API 応答の形と動画 ID の検証，動画ごとの項目の検証                      |
| `src/youtubeDataApi/videoInfo/videoValueSchemas.ts`        | 日時・サムネイル・動画時間の検証と変換                                  |
| `src/youtubeDataApi/videoInfo/parseVideosResponse.ts`      | 要求 ID との照合，動画ごとの検証と動画情報への変換                      |
| `src/youtubeDataApi/videoInfo/types.ts`                    | `VideoMetadata` などの YouTube 関連の型                                 |
| `src/index.ts`                                             | `--transport stdio\|http` を検証し，対応する起動関数を呼ぶ共通 CLI      |
| `src/config.ts`                                            | 接続方式ごとの環境変数を検証し，起動設定を `Result` で返す              |
| `src/server/createMcpServer.ts`                            | 共通 Tool の登録，MCP インスタンスの生成と終了管理への登録              |
| `src/server/lifecycle.ts`                                  | MCP の接続終了と実行中 Tool の後始末を追跡する                          |
| `src/runtime/processShutdown.ts`                           | プロセスの終了理由・コード・期限と後始末・ログ終了を管理する            |
| `src/runtime/createDuplicateErrorCheck.ts`                 | transport と server へ重複して通知された Error の判定                   |
| `src/runtime/runApplication.ts`                            | 設定とクライアントの生成，シグナル登録，起動処理の選択                  |
| `src/transport/stdio.ts`                                   | SDK の `serveStdio` へ接続し，EOF を起動関数へ通知する                  |
| `src/transport/http.ts`                                    | loopback 待受，Host／Origin・path の検査，SDK との接続，HTTP 資源の終了 |
| `src/runtime/runHttpServer.ts`                             | HTTP 待受開始と HTTP 固有の後始末                                       |
| `src/runtime/runStdioServer.ts`                            | stdio の起動，障害通知と stdio 固有の後始末                             |

`src/index.ts` は Node.js の `parseArgs` で起動引数を検査します．
`--transport` の省略時と `stdio` 指定時は stdio，`http` 指定時は HTTP を選択して `runApplication` を呼びます．
未知のオプション・余分な位置引数・不正な値ではサーバーを生成せず，固定の利用案内を `stderr` へ記録して終了します．
この引数エラーも `createProcessShutdown` の期限とログ終了を使いますが，`server.stopping` は記録しません．

`runApplication` は接続方式に応じた `readStdioConfig`・`readHttpConfig` と runner を `launch` へ渡します．
`launch` は API キーを検証してから YouTube クライアントを一度生成し，どの方式でも同じ手順で失敗を記録します．
Gemini API キーが設定されていれば，`launch` は動画の解析器も一度だけ生成し，モデル名とともに渡します．
キーがなければ解析器を生成せずに `null` を渡し，サーバーはそのまま起動します．
`createToolDependencies` は API キーのクライアントと，選択中のチャンネルの OAuth クライアントを取得する関数を用意します．
`createMcpServer` はこれらを `registerTools` に渡し，`registerTools` は各 Tool に必要なものを渡します．
`runApplication` は，クライアント生成関数を省略すると `createYoutubeClient` を使います．
解析器の生成関数を省略すると，`createGeminiClient` と `createGeminiVideoAnalyzer` で Gemini の解析器を作ります．
E2E ではローカル HTTP サーバーへ接続する生成関数を渡します．
この引数による差し替えはテストの組立てに使い，利用者向けの環境設定には通信先の指定を追加しません．

## 公開検索

[`search-youtube`](../../guides/ja/tools.md#search-youtube) は，公開動画・チャンネル・再生リストの候補を 1 ページずつ返します．
たとえば「京都散歩」に字幕条件を加えると，検索対象は動画だけになります．
動画の詳細が必要な場合は，クライアントが候補の `id` を選んで `get-video-info` を別に呼びます．

`registerTools` は [registerSearchYoutube](../../../src/tools/searchYoutube/registerSearchYoutube.ts) に，
サーバーの API キーを使う `youtubeClient` と共有の `runTool` を渡します．
この Tool は Google 連携の状態を読みません．
MCP SDK が入力の型やキーを検査します．
登録した関数は検査を通った入力を `runTool` 経由で [handleSearchYoutube](../../../src/tools/searchYoutube/handleSearchYoutube.ts) に渡します．

1. `resolveSearchPageRequest` が初回の条件・種類・件数を決めます．
   条件が空または矛盾している場合は，チャンネルを照会する前に `2014` を返します．
   続きでは `decodeSearchCursor` が確定済みの条件・件数・ページ位置を復元し，復元できなければ `2015` を返します．
2. 初回に `channel` があれば，`normalizeChannelReference` が ID またはハンドルを取り出します．
   ハンドルの場合だけ `fetchChannelIdForHandle` が `channels.list` を呼び，検索条件に使う `channelId` を得ます．
3. [fetchSearchPage](../../../src/youtubeDataApi/search/fetchSearchPage.ts) が `search.list` を 1 回呼びます．
   `parseSearchResponse` は各候補の種類に対応する ID を読み，順序を保って URL と表示項目を付けます．
   1 件でも識別できなければページ全体が `3006` で失敗します．
4. 次の位置を示す `nextPageToken` があれば，`encodeSearchCursor` が検索条件・件数と一緒に符号化します．
   `handleSearchYoutube` はその文字列を `nextCursor` に入れ，トークンがなければ `null` を入れます．
   空のページでも同じ規則を使います．

ハンドル照会と検索は同じ中止信号を受け取ります．
中止後は次の要求を開始せず，結果も返しません．
カーソルには検索語や位置が含まれ得るため，ログに残しません．

## チャンネル詳細と登録先

たとえば [公開検索](#公開検索) のチャンネル候補の `id` を `channels` 配列に入れると，
`get-channel-info` で相手の公開情報を，`check-my-subscriptions` で使用中のチャンネルからの登録状況を確認できます．
[registerTools](../../../src/tools/registerTools.ts) は 4 本を読み取り専用で登録します．
MCP SDK が入力を検査した後，登録した処理が `getToolRequestSignal` から中止信号を受け取り，`runTool` 経由でハンドラーを呼びます．

| ハンドラー                                                                                          | 認証と担当                                                                                |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [handleGetChannelInfo](../../../src/tools/getChannelInfo/handleGetChannelInfo.ts)                   | API キーで `fetchChannelDetails` を呼ぶ．公開項目を選び，入力ごとの詳細またはエラーを返す |
| [handleGetMyChannelInfo](../../../src/tools/getMyChannelInfo/handleGetMyChannelInfo.ts)             | 使用中の認可で `channels.list` の本人 1 件を照合し，所有者限定の `ownerOnly` を加える     |
| [handleListMySubscriptions](../../../src/tools/listMySubscriptions/handleListMySubscriptions.ts)    | 使用中の認可で登録先を 1 ページ取得し，続きの位置と一覧の上限超過を別々に返す             |
| [handleCheckMySubscriptions](../../../src/tools/checkMySubscriptions/handleCheckMySubscriptions.ts) | 使用中の認可で登録を照会し，API キーでハンドルの解決と必要な存在確認を行う                |

### 登録先と登録状況の照合

自分の情報を読む 3 本は，実行時に `getActiveChannelClient` に `read` を指定し，結果本体を返す前に `confirmStillActive` を呼びます．
取得中に選択が変わった場合（`3210`）や取得した本人の ID が異なる場合（`3211`）は，取得済みの本体を破棄します．

一覧と指定照会は [fetchSubscriptionsPage](../../../src/youtubeDataApi/subscriptions/fetchSubscriptionsPage.ts) を共用します．
`parseSubscriptionsPage` は登録した側の ID を照合し，登録先の ID と登録そのものの ID を区別します．
`projectSubscription` が返す 1 件は，一覧の `subscriptions` の要素と，登録済みの `subscription` で同じ形です．

- 一覧では `resolveSubscriptionPageRequest` が初回条件か，カーソル内の使用先，並び順，件数，説明文の上限，ページ位置を復元します．
  別の使用先のカーソルは取得前に `2017` で拒否します．
  `nextCursor` が `null` でも，報告総数が 1,000 件を超えれば `exceedsListingLimit` は `true`，総数不明なら `null` です．
- 指定照会では [lookupSubscriptions](../../../src/tools/checkMySubscriptions/lookupSubscriptions.ts) が
  異なる登録先 ID を最大 50 件ずつ `forChannelId` に指定し，各組の続きも取得します．
  照会が完了して登録のない相手のうち，存在が未確認の ID だけを `fetchExistingChannelIds` に渡します．
  存在を確認できた場合だけ `notSubscribed`，判定できなければ `unknown` を返します．

公開詳細と指定照会は `prepareChannelInputs` で入力位置と重複を保持し，異なるハンドルが 10 件を超える場合は通信前に `2016` を返します．
`lookupChannelHandles` は同時に最大 5 件を照会し，中止後は次の要求を開始しません．
正常な該当なしだけなら `isError` は `false` です．
一括取得の通信に失敗した場合は，`runTool` が確認済みの結果と入力別のエラーを含む本体を `isError: true` で返します．

## コメントの取得

親コメントはスレッドの起点です．
返信を読むには，親の取得結果にある `parentCommentId` を `list-comment-replies` に渡します．
親と返信のどちらのハンドラーも，公開動画を含めて `getActiveChannelClient('readComments')` で選択中のチャンネルの OAuth クライアントを取得します．
必要な `youtube.force-ssl` 権限がなければ `3236` を返します．
`viewerRating` はこのチャンネル自身による評価です．

1. `handleListCommentThreads` は `video` か `channel` の一方を受け取ります．
   チャンネルのハンドルは `channels.list` で ID に解決します．
   `fetchCommentThreadsPage` は `commentThreads.list` に動画またはチャンネルの ID と `moderationStatus: 'published'` を渡します．
   動画では `time` と `relevance` を選べ，チャンネルでは `time` を使います．
2. `handleListCommentReplies` は親の `snippet.topLevelComment.id` に由来する ID を受け取ります．
   `fetchCommentRepliesPage` はその ID を `comments.list` の `parentId` に渡します．
   親も返信も API の順序を保ち，公開状態が `published` または省略された行を採用します．
   保留・スパム・拒否の行を除外し，未知の公開状態や不正な公開行があればページの取得をエラーとします．
3. 続きを読むときは `cursor` だけを渡します．
   カーソルはツール，解決済みの対象，閲覧チャンネル，ページ件数，親の並び順，YouTube のページトークンを引き継ぎます．
   別のツールや閲覧チャンネルで使うと `2010` を返します．
   除外後に空になったページにも続きがあり得ます．
   YouTube の次ページトークンがない場合にだけ `nextCursor` は `null` になります．
   両ハンドラーはページを返す直前に `confirmStillActive` を呼び，取得中に選択が変わっていれば `3210` を返します．

[親の取得](../../../src/tools/listCommentThreads/handleListCommentThreads.ts)・[返信の取得](../../../src/tools/listCommentReplies/handleListCommentReplies.ts)・[公開状態の検証](../../../src/youtubeDataApi/comments/commentSnippetSchema.ts)

## 連携済みチャンネルとコメントの書き込み

`registerTools` は 26 本すべてを同じ `runTool` に接続します．
読み取りは 16 本，繰り返すと重複し得る追加は 4 本，既存の内容を変更する操作は 6 本です．
`tools/list` は Google 連携前でも利用でき，保管庫の読み取りや外部通信は行いません．

[createToolDependencies](../../../src/tools/createToolDependencies.ts) は起動時に実行環境の保管庫を一度選びます．
連携一覧の読み取り関数と `createActiveChannelClientProvider` は選択結果を共有し，登録内容は実行時に読み直します．
`list-connected-channels` の実行時に，次の順に処理します．
[handleListConnectedChannels](../../../src/tools/listConnectedChannels/handleListConnectedChannels.ts) は，
`readConnectedChannels` で登録 ID と使用中のチャンネルを読みます．
未連携なら空の一覧を返します．
登録があれば API キーで 50 件ずつ公開名を照会し，保管庫を再読して，最後の選択と登録順で返します．
照会に失敗すると取得済みの名前と ID をエラーに添えますが，登録が増えた場合は `3210` を優先し，一覧を破棄します．

たとえば親コメントに返信する場合，クライアントは連携一覧の `activeChannelId` と親一覧の同じ行の 3 つの ID を使います．
確認した名義は `expectedActiveChannelId`，動画 ID は `video` に指定し，`threadId` と `parentCommentId` を添えます．
利用者に宛先・名義・本文を示して同意を得るのはクライアントの役割です．

1. 登録した処理は，入力検証後に `getToolRequestSignal` で中断を受け取り，`runTool` から `handleReplyToComment` を呼びます．
   投稿・返信・編集・削除は操作別のハンドラーで種類と出力スキーマを固定し，
   [handleCommentWrite](../../../src/tools/commentWrite/handleCommentWrite.ts) に渡します．
2. [prepareCommentWrite](../../../src/tools/commentWrite/prepareCommentWrite.ts) は動画 ID を正規化し，
   `getActiveChannelClient` でトークン更新前に名義を比較します．
   不一致なら `3237` で中止します．
   新規投稿の事前照会は 0 回，返信の作成と親の編集・削除ではスレッドの照会が 1 回です．
   返信の編集・削除では，返信自身の ID でも照会し，合計 2 回で所属と投稿者を確認します．
3. [sendCommentWrite](../../../src/youtubeDataApi/comments/sendCommentWrite.ts) は `confirmStillActive` で名義を再確認します．
   変更時は `3210` で中止し，一致した場合だけ当初の認可で 1 回送ります．
   `classifyCommentWriteResponse` が成否を判定し，`handleCommentWrite` が公開結果を検証します．
4. `runTool` は結果本体を `structuredContent` と JSON テキストで返します．
   未実行・拒否・結果未確認では `isError` が真になり，`requestedTarget` は依頼した ID だけを示します．
   動画の正規化に失敗した場合はテキストだけを返します．
   外部から中断された場合は中断を伝え，書き込みは再送しません．

ログには本文，返された原文，認証情報，生の応答，中断理由を残しません．
[送信回数と実機での確認](./testing.md#コメント書き込みのテスト) も参照してください．

## 再生リストの管理

収録項目は，動画を再生リストに収録した 1 回分を表します．
たとえば，同じ動画を 2 回収録すると，2 件の `videoId` は同じでも `playlistItemId` は異なります．
収録項目を選んで移動・削除する場合と，リスト自体を編集・削除する場合とでは，YouTube に渡す ID が変わります．

### 一覧の取得と収録項目の選択

`list-channel-playlists` は，サーバーの API キーで指定チャンネルの公開リストを取得します．
`handleListChannelPlaylists` はチャンネル ID・ハンドル・チャンネル URL を正規化し，ハンドルの場合は `channels.list` で ID を取得します．
`fetchChannelPlaylistsPage` はその ID で `playlists.list` を呼び，公開と確認できたリストを 1 ページずつ返します．
最終ページまで取得して公開リストが 0 件なら空の一覧として成功し，照会自体に失敗した場合はエラーを返します．

`list-playlist-items` は，通常の一覧では 1 回につき 1 ページを返します．
`match` を指定すると `listMatchingPlaylistItems` は最初のページを API キーで取得します．
YouTube がアクセス拒否またはリストが見つからないと応答した場合，選択中のチャンネルの読み取り権限でそのページを再取得します．
最初に成功した認証方法で指定動画のすべての収録項目を取得し，リスト内の収録順に返します．
`playlistPosition` はリスト全体で 1 から数えた位置です．
同じ動画の 2 回目の収録分だけを外すなら，クライアントは該当する 2 番目の項目の `playlistItemId` を `remove-videos-from-playlist` に渡します．

### 所有するリストへの書き込み

`remove-videos-from-playlist`・`update-playlist`・`delete-playlist` は，選択中のチャンネルの書き込み権限を取得します．
`confirmOwnedPlaylistTarget` がそのチャンネルによるリストの所有を確認します．
各書き込みを担当する関数は，送信直前に `confirmStillActive` を呼び，同じチャンネルが選択されているかを再確認します．

| Tool                          | API 操作と結果                                                                                                                                                                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `remove-videos-from-playlist` | `handleRemoveVideosFromPlaylist` が収録項目 ID の所属を確認し，リストにある ID ごとに 1 回ずつ `playlistItems.delete` を呼びます．結果には各項目の状態が残ります．                                               |
| `update-playlist`             | `handleUpdatePlaylist` が `fetchPlaylistForUpdate` で現在の設定を読み，`buildPlaylistUpdateText` が原文と各言語の訳に編集内容を反映します．`updatePlaylist` は組み立てたデータを `playlists.update` で送ります． |
| `delete-playlist`             | `deletePlaylist` がリスト ID を `playlists.delete` に渡します．リストとその収録項目が削除され，動画自体は YouTube に残ります．                                                                                   |

たとえば，登録済みの日本語訳の説明だけを変えるには，`targetLanguage` に `ja` を指定して新しい説明を渡します．
このとき，日本語のタイトルとほかの言語の訳には取得時の値を使います．
YouTube が `snippet` の更新に原文のタイトル（`snippet.title`）を要求するため，原文も取得して送ります．
公開範囲も変える場合，`updatePlaylist` は取得時のポッドキャスト設定があればその値も送ります．

`classifyPlaylistManagementResponse` は，HTTP 200 の応答でリスト ID，全言語のテキスト，送信した公開範囲とポッドキャスト設定を照合し，一致すれば `updated` と判定します．
説明の消去を指定した言語と，原文と訳を入れ替えた 2 言語では，`matchesPlaylistUpdateText` は空の説明を空文字と項目の省略のどちらでも受け入れます．
HTTP 204 を受け取ると，収録項目の削除は `removed`，リスト全体の削除は `deleted` と判定します．
書き込み送信後に結果を確認できなければ `unconfirmed` を返し，同じ要求を自動で再送しません．

これらの読み取り・書き込みと結果に対応する試験は，[再生リスト管理のテスト](./testing.md#再生リスト管理のテスト) を参照してください．

### 収録項目の移動

`handleMovePlaylistItem` はリスト指定を ID に正規化し，選択中のチャンネルの書き込み権限を取得します．
リストの所有者と，移動先が収録件数以内かを確認します．
続いて `playlistItemId` を検索し，指定リストへの所属と収録動画の参照を検証します．
これらの確認に失敗すると `notExecuted` を返します．
たとえば，3 件のリストで 4 番目を指定すると，更新を送信する前に `3311` を返します．

`movePlaylistItem` は送信直前にチャンネルの選択を再確認し，同位置への移動でも `playlistItems.update` を 1 回送ります．
要求には確認済みの項目 ID・リスト ID・動画の参照と，`playlistPosition` から 1 を引いた YouTube の位置を使います．
HTTP 200 の応答の項目 ID・リスト ID・位置が要求と一致すると，`moved` と 1 始まりの確定位置を返します．
明示的な拒否は `failed` になり，手動順を必要とする拒否のコードは `3310` です．
送信後に結果を確認できない場合は `unconfirmed`（`3304`）を返して自動再送は行いません．
現在位置は同じ項目 ID を一覧で読み直して確認します．

[移動ハンドラー](../../../src/tools/movePlaylistItem/handleMovePlaylistItem.ts)・[更新要求](../../../src/youtubeDataApi/playlists/movePlaylistItem.ts)・[応答の判定](../../../src/youtubeDataApi/playlists/classifyPlaylistManagementResponse.ts)

## 字幕一覧と本文の取得

`list-video-subtitles` は動画の字幕を全件返し，`get-video-transcript` は選んだ 1 件の本文をページに分けて返します．
たとえば英語の自動生成字幕と日本語の投稿者字幕があれば，一覧には両方が載ります．
本文で `languages: ["en", "ja"]` を指定すると英語を，さらに `subtitleType: "manual"` を指定すると日本語を選びます．

1. [一覧](../../../src/tools/listVideoSubtitles/handleListVideoSubtitles.ts) では動画 ID を正規化します．
   [本文の初回](../../../src/tools/getVideoTranscript/handleGetVideoTranscript.ts) でも同じ正規化を行い，
   どちらも [fetchSubtitleInventory](../../../src/tools/videoSubtitles/fetchSubtitleInventory.ts) を要求ごとに 1 回呼びます．
   `fetchSubtitleInfo` は字幕情報を調べるときだけ yt-dlp に `youtube:skip=translated_subs,hls` を渡します．
   `detectSubtitleGaps` は取得漏れを検出し，`collectSubtitleCandidates` は自動翻訳を除いて元のタグと形式を残します．
2. 一覧は両種類の完全性を確かめ，[buildSubtitleList](../../../src/tools/videoSubtitles/buildSubtitleList.ts) で公開用の行にまとめます．
   取得不可の字幕も理由付きで残し，本文の取得，音声言語の照会，保存は行いません．
3. 本文では [decideSubtitleSelection](../../../src/tools/getVideoTranscript/decideSubtitleSelection.ts) が希望順に必要な種類の完全性を調べます．
   取得可能な候補の順位が確定すれば，未使用の下位の種類に不備があっても選択できます．
   言語未指定で，選んだ種類に既知の言語タグが 2 種類以上ある場合だけ，サーバーの API キーで既定音声言語を照会します．
   [fetchVideoSubtitles](../../../src/tools/getVideoTranscript/fetchVideoSubtitles.ts) は，
   `selectSubtitleCandidate` で 1 件に絞り，同じ要求で得た動画情報と元タグを `fetchSelectedWebVtt` に渡します．
   取得失敗時にほかの候補は試しません．
4. 候補がない場合は両種類の完全性を確認します．
   不完全なら原因のエラーだけを返し，完全なら対象 0 件を `3109`，条件に合う取得候補なしを `3119` と区別します．
   配信直後の対象 0 件は録画処理中の `3106` です．
   `3119` のときだけ，`handleGetVideoTranscript` が同じエラーの番号・メッセージと全一覧を失敗応答に添えます．
5. 本文を取得できたら，時刻付き字幕形式の WebVTT を区間に変換して保存します．
   `cursor` 単独の要求では `readNextTranscriptPage` が保存済みの続きを返し，外部照会を行いません．

両 Tool は要求ごとに 50 秒の期限と MCP の中断通知を処理全体に適用します．
`trackCleanup` が子プロセスや一時ファイルの後始末を追跡し，サーバー終了時に完了を待ちます．

## 動画の解析

`analyze-video` は，公開動画の指定した区間と利用者の質問を Gemini に送り，回答と根拠の場面を返します．
この Tool は v1.4.0 で加わりました．
Tool の処理（`src/tools/analyzeVideo/`）は Gemini の SDK を直接使わず，`src/videoAnalysis.ts` の `VideoAnalyzer` 型を通して解析を依頼します．
`src/gemini/` がこの型を実装するため，Tool の処理と `src/gemini/` は互いを import しません．
テストでローカルの模擬 API へ送る場合や，将来ほかの解析方式を使う場合も，Tool の処理を変えずに解析器を差し替えられます．

`VideoAnalyzer` の `analyze(request, signal)` は，1 回の解析要求を再試行せずに送ります．
`request` は `VideoAnalysisRequest` で，正規化した動画 ID，確定した解析範囲 `range`，省略可能な `fps`・`mediaResolution`，質問，モデル名を持ちます．
成功すると `Result<VideoAnalysis>` の `data` に，回答 `answer` と根拠の場面の配列 `evidence` が入ります．
Gemini の拒否や通信の失敗は，分類したエラーを持つ失敗の `Result` で返します．
`signal` が中止された場合は `signal.reason` で拒否するため，呼び出し側は時間切れとクライアントの中止を区別できます．

次の図の実線は起動時に生成した値の受け渡し，点線は型への依存を表します．

```mermaid
flowchart LR
  RA["runApplication：起動時"] -- "キーがあれば一度生成" --> G["createGeminiVideoAnalyzer（src/gemini/）"]
  RA -- "解析器とモデル名" --> H["handleAnalyzeVideo（src/tools/analyzeVideo/）"]
  G -.-> T["VideoAnalyzer 型（src/videoAnalysis.ts）"]
  H -.-> T
```

### 1 回の呼び出しの流れ

`handleAnalyzeVideo` は次の順に処理します．
途中の処理が失敗すると，その `Result` をそのまま返し，後の処理には進みません．

1. Gemini の設定 `videoAnalysis` が `null` なら，YouTube にも Gemini にも要求を送らずに `3401` を返します．
2. `normalizeVideoId` で入力の動画 URL・ID を正規化し，`fetchVideos` の `videos.list` 1 回で動画の長さを読みます．
   この要求には YouTube の要求の期限を使います．
   応答に動画がなければ `3005`，長さがなければ（配信中・配信予定の動画）`3411` を返します．
3. `resolveAnalysisRange` が，入力の `startSeconds`・`endSeconds`，動画の長さ，1 回に解析できる長さから解析範囲を決めます．
   範囲が不正なら `2011` を返します．
4. `runWithDeadline` が，50 秒の期限（`ANALYSIS_TIMEOUT_MS`）とクライアントの中止をまとめた `signal` を作り，`analyze` を呼びます．
   期限に達すると `3407` を返し，クライアントが中止した場合は中止の理由で拒否します．
5. 成功すると，回答と根拠に，解析した範囲 `analyzedRange`，動画の長さ，使った設定 `settings` を加えて返します．
   根拠の時刻は Gemini が返した位置のままで，解析範囲の外にあっても除きません．

### 1 回に解析できる長さ

`src/tools/analyzeVideo/analysisLimits.ts` は，画質ごとの 1 フレームのトークン数 `TOKENS_PER_FRAME`，
音声 1 秒のトークン数 `AUDIO_TOKENS_PER_SECOND`，1 回の入力の上限 `MAX_ANALYSIS_TOKENS` を定めます．
`resolveAnalysisRange` は，fps と画質から 1 秒あたりのトークン数を見積もり，上限に収まる秒数を求めます．
終了位置は，開始位置にその秒数を足した位置と，要求された終了位置（省略時は動画の長さ）の小さい方です．
ただし，上限で切った残りが 2 秒（`MIN_REMAINING_SECONDS`）未満になる場合は，残りも今回の範囲に含めます．
YouTube が返す長さが再生ページの表示より 1 秒長い動画では，最後の 1 秒から始まる区間を Gemini が拒否するためです．
見積もりの値は，2026 年 12 月 11 日に既定のモデル `gemini-4-hydrogen` で測ったトークン数に基づきます．

### `src/gemini/` の分担

| ファイル                                  | 担当                                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------- |
| `src/gemini/createGeminiClient.ts`        | キー・API の版 `v1`・送信先を明示した SDK クライアントの生成と，SDK のデバッグ出力の無効化  |
| `src/gemini/createGeminiVideoAnalyzer.ts` | `VideoAnalyzer` の実装．`interactions.create` を再試行なしで 1 回送り，完了をログに記録する |
| `src/gemini/buildAnalysisRequest.ts`      | 動画の URL と区間，fps・画質，指示文と質問，回答の JSON スキーマから要求を組み立てる        |
| `src/gemini/analysisAnswerSchema.ts`      | 回答の形と，根拠の時刻（`M:SS`・`H:MM:SS` の文字列）の検証と秒への変換                      |
| `src/gemini/parseAnalysisResponse.ts`     | 応答の状態と回答を検証し，`VideoAnalysis` に変換する                                        |
| `src/gemini/classifyGeminiError.ts`       | SDK の失敗を，HTTP の状態と本文の理由から `3402`〜`3406`・`3408`〜`3410` に分類する         |
| `src/gemini/readAnalysisUsage.ts`         | ログに記録するトークン数を応答から読み，不正な値を記録から外す                              |

SDK は応答を検証しないため，`parseAnalysisResponse` と `readAnalysisUsage` が使う項目をすべて検証します．
`createGeminiClient` はキー・送信先・API の版を引数で指定するため，`GEMINI_API_KEY` などの SDK の環境変数はキーの送信先を変えられません．
SDK のデバッグ出力はキーを含む要求ヘッダーを標準出力に書き，stdio の MCP 通信も壊すため，`GOOGLE_GENAI_DEBUG` を環境から取り除きます．

`classifyGeminiError` は，HTTP の失敗を次のように分類します．
通信が完了しなければ `3408`，応答の本文を SDK が解析できなければ `3410` です．

| HTTP の状態 | 本文の理由                                                  | 番号   |
| ----------- | ----------------------------------------------------------- | ------ |
| 400         | `API_KEY_INVALID`                                           | `3402` |
| 400         | それ以外，または理由なし                                    | `3406` |
| 401         | ―                                                           | `3402` |
| 402         | ―                                                           | `3403` |
| 403         | 理由なし                                                    | `3405` |
| 403         | `FREE_TIER_VERIFICATION_REQUIRED` または `BILLING_DISABLED` | `3403` |
| 403         | それ以外の理由                                              | `3402` |
| 404         | ―                                                           | `3406` |
| 429         | ―                                                           | `3404` |
| それ以外    | ―                                                           | `3409` |

2026 年 12 月 11 日の要求では，理由が付いたのは無効なキーの応答だけでした．
メンバー限定・配信予定の動画は理由のない 403 だったため，これを `3405` とします．
動画が扱えない画質，配信中の動画，最後の 1 秒から始まる区間は 400，未知のモデルは 404 で，どれも同じ要求が再び失敗するため `3406` とします．

[解析ハンドラー](../../../src/tools/analyzeVideo/handleAnalyzeVideo.ts)・[解析範囲](../../../src/tools/analyzeVideo/resolveAnalysisRange.ts)・[解析器](../../../src/gemini/createGeminiVideoAnalyzer.ts)・[エラーの分類](../../../src/gemini/classifyGeminiError.ts)

## 接続方式と終了管理

`createMcpServer` は SDK が必要とする接続・要求ごとに新しい `McpServer` を生成します．
Tool は両方式で同じ定義を登録し，HTTP では個別要求の終了後も待受を続けます．
`createMcpServerLifecycle` は生成済みインスタンスと，接続・Tool の終了を待つ Promise を保持します．
SDK の `onclose` が先に呼ばれても，Tool の後始末が完了するまで追跡対象から除外しません．

次の図の矢印は，起動処理の呼び出しとデータの受け渡しを表します．
`runApplication` は選択した接続方式だけを起動し，transport は接続・要求ごとに `createMcpServer` を呼びます．

```mermaid
flowchart TD
  I["index.ts：起動引数"] --> A["runApplication"]
  A --> C["接続方式の設定の読み取り・YouTube クライアント生成"]
  A --> S["createStdioRunner"]
  A --> H["createHttpRunner"]
  S --> PS["createProcessShutdown：プロセス終了管理"]
  H --> PS
  S --> ST["startStdioServer"]
  H --> HT["startHttpServer"]
  ST --> F["createMcpServer：共通 Tool を登録"]
  HT --> F
  F --> L["lifecycle：接続と Tool の終了を追跡"]
```

HTTP は Node.js の `http.Server` で `127.0.0.1` に待ち受けます．
Host／Origin の検査後，`/mcp` の要求を `toNodeHandler` から `createMcpHandler` へ渡します．
SDK が本文の上限・プロトコル検証・JSON／SSE 応答を扱い，アプリは独自の JSON-RPC parser を持ちません．
`HttpServerHandle.port` は実際に待ち受けた port を返します．
内部テストでは `port: 0` により空き port を選べますが，利用者の `HTTP_PORT=0` は設定エラーです．

終了管理には接続方式に応じた後始末を渡し，終了理由ごとの既定コードは共通の定義から選びます．
停止要求を受けると `createProcessShutdown` が最初の理由を保持し，既存の非ゼロ終了コードを優先して，1 秒の期限を一度設定します．
後始末を開始する関数は同期的に呼び出し，`lifecycle.close()` と transport の終了を並行して開始します．
`createProcessShutdown` は，渡されたすべての後始末が完了してから `shutdownLogging()` を呼びます．
HTTP の後始末は起動中の待機を中止し，停止要求時の起動 Promise が解決または拒否されるまで待ちます．
期限を超える場合は HTTP の強制切断を試みた後，ログの打切りとプロセス終了へ進みます．
stdio では期限時の HTTP 接続切断は行いません．
起動後の未捕捉の例外と Promise の拒否は，`runApplication` が `server.runtime_failed` を記録し，同じ終了処理へ進みます．
`lifecycle` や transport は独自の終了期限を追加せず，共通の終了方針は `createProcessShutdown` が管理します．
通常の HTTP 要求の拒否・切断はその要求だけを終了し，待受自体の障害とは区別します．
待受ポート・許可ホスト・接続元の設定は，接続ガイドの [ポートや接続元を変更するとき](../../guides/ja/connections.md#ポートや接続元を変更するとき) を参照してください．
HTTP 要求のサイズ上限と受信期限は [README の HTTP 起動](../../../README.ja.md#streamable-http-で起動する場合) を参照してください．

## import と実行時の解決

親ディレクトリをたどる `../` で始まる import は使わず，対象のルートディレクトリに応じたエイリアスで参照します．
例えば `src/tools/getVideoInfo/handleGetVideoInfo.ts` が共有ロガーを使う場合は，次のように書きます．

```ts
import { logger } from '#src/logging/index'
```

`#src/*` は `src/`，`#lib/*` は `lib/`，`#test/*` は `test/`，`#scripts/*` は `scripts/` に対応します．
エイリアスには拡張子を付けず，同じディレクトリや子ディレクトリへの相対 import では `./constants.ts` のように `.ts` を付けます．
ESLint は，`lib/` から `#src/*`・`#test/*`・`#scripts/*`，
`src/` から `#test/*`・`#scripts/*` への参照を禁止します．
基盤はアプリに依存せず，製品コードはテストや開発用スクリプトに依存しない構成を保ちます．

対応表は Node.js 標準の `package.json` の `imports` に集約します．
`#src`・`#lib` は `development` 条件が有効なときに `.ts` のソースを選び，それ以外では `dist/` 内の `.js` を選びます．
例えば `#src/logging/index` の解決先は，開発時には `src/logging/index.ts`，本番実行時には `dist/src/logging/index.js` です．
`#test`・`#scripts` はビルド対象外のため，どちらの条件でも `.ts` のソースを指します．

| 実行経路                                                                                   | 解決条件                                                                                                  |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| 型チェック・ビルド・TypeDoc                                                                | `tsconfig.json` の `customConditions: ['development']` でソースを解析する                                 |
| `npm run dev`・`npm run dev:http`・`npm run test:cases:check`・`npm run test:cases:export` | tsx に `--conditions=development` を渡し，ソースを実行する                                                |
| Vitest のテスト・登録情報の収集                                                            | `vitest.config.mjs` の `ssr.resolve.conditions` で `development` と Node 用の条件を有効にし，ソースを読む |
| ログの結合テスト用子プロセス                                                               | Node.js に `--conditions=development` を渡し，ソースを実行する                                            |
| `npm start`・`npm run start:http`・Inspector・E2E のサーバー子プロセス                     | `development` 条件を付けず，ビルド済み JavaScript を実行する                                              |

`--conditions=development` は，`imports` の `development` 分岐を選ぶための Node.js の起動オプションです．
環境全体の `NODE_OPTIONS` に常設せず，開発用の起動コマンドに限定します．
E2E で試験用 TypeScript を事前に読み込む場合も，サーバー本体は `dist/` を参照します．

コンパイル後にもエイリアスは残るため，実行用の配置には `dist/` と依存パッケージに加え，`imports` を定義した `package.json` が必要です．
`./` で始まる相対 import の `.ts` 拡張子は，TypeScript の `rewriteRelativeImportExtensions` で `.js` に書き換えます．
禁止対象と整形の分担は，[開発手順のコード規約](./workflow.md#コードの規約と整形) を参照してください．

## 結果型とエラー

アプリケーションの失敗は，標準の `Error` を継承する `AppError` で表します．
`src/errors/errorConfigs.ts` のカタログへ，種類ごとの番号・重大度・メッセージを定義します．
例えば `YOUTUBE_HTTP_ERROR` のメッセージは `YouTube API returned HTTP {httpStatus}.` です．
生成時に `params` を渡すと埋め込みを置き換え，捕捉した元例外があれば `cause` に保持します．
エラーの種類を追加しても，その種類専用の生成関数を追加する必要はありません．

`errorConfigs` のキーから，名前を値に持つ `ERROR_NAMES` をモジュール読み込み時に自動生成します．
例えば `ERROR_NAMES.YOUTUBE_HTTP_ERROR` の値は文字列 `'YOUTUBE_HTTP_ERROR'` です．
`ERROR_NAMES` を `EN` という別名で読み込むと，`EN.YOUTUBE_HTTP_ERROR` のように名前を参照できます．
プロパティ参照を使うことで，エディターの定義への移動や名前変更を利用できます．
直接名前文字列を指定する場合も，定義されたキーを表す `ErrorName` 型で検査されます．

成功・失敗を値として返す処理では，成功時の値の型を `T` とした `Result<T>` を使います．
成功は `success(data)` で作り，呼び出し元は `ok: true` と `data` を受け取ります．
失敗は `failure(name, { params, cause })` で作り，呼び出し元は `ok: false` と `error` を受け取ります．
`failure()` が内部で `AppError` を生成するため，取得・解析処理でコンストラクターを重ねて呼ぶ必要はありません．
`params` の必須性と内容は，エラーの分類によって決まります．
例えば `YOUTUBE_HTTP_ERROR` では，`params.httpStatus` が必須です．
`cause` は任意で，捕捉した元の例外などを原因として保持する場合に指定します．

```ts
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure } from '#src/result/index'

const result = failure(EN.YOUTUBE_HTTP_ERROR, {
  params: { httpStatus: 404 },
})
// result.error.message は 'YouTube API returned HTTP 404.'．
// この生成だけでは throw せず，ログも記録しない．
```

下位の処理から受け取った失敗を上位へ返すだけなら，同じ `Result` をそのまま返します．
エラーを作り直さないため，検出時のスタックと元例外が保持されます．
Tool の入口では `result.ok` を判定し，失敗時に `logger[result.error.level]()` でカタログの重大度を選びます．
この入口で詳細ログを一度記録するため，`failure()` や失敗を伝播するだけの処理ではログを重ねません．
起動失敗や接続障害など `Result` を返さない処理では，`new AppError(name, { cause })` を使って記録します．

```ts
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'

logger.error('server.startup_failed', { error: new AppError(EN.CONFIG_MISSING_API_KEY) })
```

エラーの分類は `src/errors/errorConfigs.ts` に置きます．
`src/errors/index.ts` は `lib/errors/createAppErrorClass.ts` の生成関数へ分類定義を渡し，アプリのクラスを一度生成します．
`AppError`・`ERROR_NAMES` とエラーの関連型は `src/errors/index.ts` から読み込みます．
`Result<T>`・`success`・`failure` は `src/result/index.ts` から読み込みます．

`src/result/` は `src/errors/` を利用しますが，`src/errors/` は結果型に依存しません．
この分離により，結果を返さない起動処理やログ整形も，エラーの定義を直接参照できます．
汎用のメッセージ変数型 `MessageParams` は `lib/message.ts` から直接読み込みます．
基盤の `Result<T, E>` は失敗の型を選べますが，アプリには `E` を `AppError` に固定した `Result<T>` を公開します．
基盤の `failure(error)` は既存の値を包み，アプリの `failure(name, options)` は分類名からエラーを生成して包みます．

詳細設計のエラー一覧には，設計時点で把握した分類を記載します．
実装中に新しい失敗条件が判明したら，失敗の意味と利用者が復帰するための操作を既存の分類で表せるか確認します．
両方を表せる場合は，その分類を使います．
新しい分類が必要な場合は，発生条件，既存分類では不足する理由，利用者の復帰操作を示し，詳細設計とエラーカタログの更新を提案します．
公開エラー番号が未確定でも，アプリの処理が失敗を値として返すときは，`AppError` を持つ共通の `Result<T>` を使います．

## ログ記録 API

ログを呼ぶ処理は `src/logging/index.ts` の `logger` と `withLogContext` を使います．
`createLogging` にレベル一覧・設定取得関数・項目の変換関数を渡し，アプリで共有するロガーを一度生成します．
Pino と出力先の生成は初回のログ呼び出しまで遅延し，終了状態は生成したロガーごとに独立します．

`withLogContext` は，Tool 呼び出しごとの UUID `logContextId` と Tool 名 `toolName` をログに付ける範囲を作ります．
Node.js 標準の `AsyncLocalStorage` でこれらの情報を非同期処理に関連付けるため，取得関数や解析関数へログ用の引数を渡す必要はありません．

Tool の実行の共通処理 `runTool` が，Tool 呼び出しごとに `withLogContext()` を一度呼びます．
ログの重大度に応じて，`logger.debug()`・`logger.info()`・`logger.warn()`・`logger.error()` を呼びます．
重大度は呼び出したメソッドで決まり，通常ログとエラーを同じ形式の引数で記録できます．
`withLogContext()` は関連付けだけを担当し，開始・完了の記録，所要時間の計測，例外の捕捉は `runTool` が行います．
ログの `message` には `{name}` 形式の埋め込みを使え，対応する値を `params` へ渡します．
名前には ASCII 英字または `_` で始まる ASCII 英数字・`_` を使い，対応するキーがない箇所は置き換えずに残します．
`params` は任意のキーを持つオブジェクトで，埋め込む値は文字列化します．
整形した説明は JSON の `msg`，使った変数は `variables` に記録します．

```ts
import { logger, withLogContext } from '#src/logging/index'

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

### エラーと省略時の値

`logger` に渡す追加項目の `error` は，`AppError` を受け付けます．
標準の `Error` などを原因として記録する場合は，対応する分類の `AppError` を生成し，その `cause` に渡します．
`message` を省略すると，`AppError.message` を再展開せずに `msg` として使います．
`error` もなければ，イベント名を `params` で展開して `msg` に使います．
`params` を省略した場合は `AppError.params` を使い，指定した場合はその値だけを使います．
両者をマージせず，`AppError.params` 自体も変更しません．
`params` と `error` が両方とも未指定なら `variables` を省略します．
`AppError` の生成時とログの記録時の両方で `params` を省略した場合，`variables` は `{}` になります．

### 記録位置と公開可能な情報

通常ログと失敗ログの両方で，ログを記録した位置と呼び出し経路を自動取得します．
エラーを作成した位置と，そのエラーをログへ記録した位置は，別の項目で確認できます．
生成用の `failure()` と `AppError`，記録用の logger の内部フレームはスタックの先頭から除外します．
そのため，検出処理や記録を依頼した処理の位置から確認できます．

`params` には公開可能な値だけを渡し，API キー，入力動画 URL，動画情報，API レスポンス本文を入れません．
YouTube API の HTTP 成功応答の JSON 構文エラーは，取得処理が元例外を `cause` に保持します．
HTTP 非成功応答の本文解析が失敗した場合は，元例外を `cause` に付けず，HTTP ステータスによる分類を維持します．
本文断片を含む可能性がある元例外のメッセージは，ロガーが原因の要約を作る際に出力対象から外します．
元の `AppError` と `cause` は変更せず，メモリー上に保持する情報とログへ出す情報を分けます．
出力項目，原因の要約，伏字化の範囲，ログ欠落の条件は [ログの仕様](./logging.md) を参照してください．

## ビルドと API 文書

`tsconfig.build.json` の `rootDir` は `.` とし，`lib/` と `src/` をともにビルドします．
出力先は `dist/lib/` と `dist/src/` で，起動ファイルは `dist/src/index.js` です．
型検査・ESLint・TypeDoc も，両方のソースディレクトリを対象とします．
各 API の引数，戻り値，省略時の動作はソースの TSDoc に記載し，`npm run docs:build` で API ドキュメントを生成できます．

テストケースの説明定義・登録・一覧生成は [テストとケース管理](testing.md) を参照してください．
