# テストとケース管理

[English](../testing.md)

この文書は，テストを追加・変更する開発者向けに，ケースの説明定義，実行登録との照合，一覧の生成を説明します．
テストの実行方法と単体・結合・E2E の使い分けは [開発手順のテスト](./workflow.md#テスト) を参照してください．
ファイルパスはリポジトリルートからの相対パスです．
この文書のコマンドも，リポジトリルートで実行します．

## import とテストの実行条件

テストから製品コードを読む場合は `#src`・`#lib`，ケース定義やテスト補助は `#test`，開発用スクリプトは `#scripts` を使います．
エイリアスには拡張子を付けません．
例えば基盤のメッセージ整形を検査するテストでは，次のように参照します．

```ts
import { formatMessage } from '#lib/message'
import { caseTitle } from '#test/cases/helpers'
import { messageSuite } from '#test/cases/unit/lib/message'
```

同じディレクトリと子ディレクトリへの `./` で始まる参照は使用できます．
`vi.mock` などのモック対象も import と同じエイリアスで指定し，製品コードが読み込むモジュールと一致させます．
`../` で始まるモジュール参照は禁止し，`new URL()` などに渡すファイル位置の相対パスは使用できます．

Vitest は `ssr.resolve.conditions` で `development` 条件を有効にし，`#src`・`#lib` をソースへ解決します．
単体・結合テストとケース登録の収集では，ビルド済み `dist/` を必要としません．
ログの結合テストが起動する Node.js の子プロセスにも，`--conditions=development` を明示してソースを実行します．

E2E ではサーバーの子プロセスへ開発条件を渡さず，`#src`・`#lib` を `dist/` 内の JavaScript へ解決します．
試験用の TypeScript ファイルを `--import` で事前に読み込む場合も，製品コードはビルド済みのものを使います．
`#test`・`#scripts` は常にソースを指すため，E2E の準備処理でも同じ参照名を使えます．
`npm test` と `npm run test:e2e` は E2E に必要なビルドを先に実行し，`npm run test:watch` は単体・結合テストを実行します．

動画情報を取得する E2E では，親プロセスがローカル HTTP サーバーを起動します．
子プロセスの [startStdioServer.ts](../../../test/fixtures/startStdioServer.ts) は，
`#src/runtime/runApplication` からビルド済みの起動関数を読み，その HTTP サーバーへ接続するクライアント生成関数を渡します．
生成関数は SDK の公開設定 `rootUrl` を指定し，本番と同じ SDK の通信実装を使います．
API キーの検証，Tool 登録，stdio 接続，終了処理は製品コードが担当します．
HTTP の取得試験では [httpBootstrap.ts](../../../test/fixtures/httpBootstrap.ts) から，
ビルド済みの `runApplication` に HTTP を選択して試験用クライアント生成関数を渡し，同じ取得処理を通します．

通常の動画応答は [youtubeVideoHttpServer.ts](../../../test/fixtures/youtubeVideoHttpServer.ts) が返します．
`hl` が `ja` の要求には `snippet.localized` へ翻訳を入れ，それ以外は既定言語の内容を入れます．
[concurrentYoutubeHttpServer.ts](../../../test/fixtures/concurrentYoutubeHttpServer.ts) は 2 件の要求が届くまで応答を保留し，
処理の重なりとログ文脈の分離を確認できるようにします．
これらは `globalThis.fetch` を差し替えず，実際に届いた HTTP 要求へ応答します．

通常入口の配線も確認するため，`dist/src/index.js` 自体を起動する設定エラー試験と，
ダミー API キーによる正常起動・Tool 一覧取得・終了の試験を残します．
この正常起動の試験では動画取得を要求せず，YouTube へ通信しません．
HTTP も同じ `dist/src/index.js --transport http` を使い，CLI の選択・不正引数と HTTP 設定を検証します．

HTTP の試験範囲は次のように分けます．
新しいテストにも既存と同じ固定 ID と対応するケース定義を用意します．

| 配置                                              | 確認する境界                                                                 |
| ------------------------------------------------- | ---------------------------------------------------------------------------- |
| `test/unit/config.test.ts`                        | API キー，stdio における HTTP 設定の無視，port と hostname 一覧の検証・変換  |
| `test/unit/runtime/processShutdown.test.ts`       | 共通終了理由，期限，停止の再入と後始末・ログの終了待機                       |
| `test/integration/runtime/runHttpServer.test.ts`  | HTTP 起動中の停止と起動後に返る handle の後始末                              |
| `test/unit/server/lifecycle.test.ts`              | 明示 close と SDK の onclose，重複終了，Tool の後始末待機                    |
| `test/integration/server/createMcpServer.test.ts` | 共通 Tool の登録と，別インスタンスの生成・停止                               |
| `test/integration/transport/http.test.ts`         | 実 HTTP の Host／Origin・path・本文上限，新旧 protocol，切断の分離・起動中止 |
| `test/e2e/http.test.ts`                           | 共通 CLI からの HTTP 起動，Tool の一覧・入出力，設定・引数の不正             |
| `test/e2e/httpShutdown.test.ts`                   | 子プロセスの SIGINT／SIGTERM，終了コードの保持，実行中要求の中止と終了期限   |

transport の結合テストは `startHttpServer` に内部設定の `port: 0` を渡し，
返された `HttpServerHandle.port` から実際の接続先を取得します．
これは衝突を避けるテスト用の組立てであり，環境変数 `HTTP_PORT=0` を許可する変更ではありません．
子プロセス・HTTP 接続・fixture はテスト終了時に閉じ，固定時間の待機だけで後始末の完了を判定しないようにします．
自動試験のローカル接続は，実 YouTube API・Inspector・外部 proxy 経由の接続成功を示すものではありません．

ESLint の依存方向と構文別の禁止規則は，
[test/integration/config/eslint.test.ts](../../../test/integration/config/eslint.test.ts) で検証します．
実際の `eslint.config.mjs` を使い，仮想ファイルの配置とソース文字列を `ESLint.lintText` へ渡します．
`lib/`・`src/` の禁止方向だけでなく，許可する参照と既存の `../` 禁止も確認します．
この試験では参照規則を検証し，型情報を必要とする検査は通常の `npm run lint` が担当します．

## 再生リスト管理のテスト

v1.2.0 で追加した収録項目の選択，本人のリストの編集・削除，チャンネルの公開一覧について，テストと実装の対応を示します．
表のリンク先では，各関数に対してローカルの試験データを使い，次の動作を確かめています．

| ツール                        | 確認する動作                                                                                                                                                        | 対応するテスト                                                                                                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list-playlist-items`         | 各動画の収録候補を全ページから集め，同じ動画を複数回収録していても，各回の `playlistItemId` と 1 から始まる位置を返す．                                             | [listMatchingPlaylistItems](../../../test/integration/tools/listPlaylistItems/listMatchingPlaylistItems.test.ts)                                                                                                                    |
| `remove-videos-from-playlist` | 並べ替え後も選んだ収録項目だけを外す．2 件目の削除応答が失われた場合は，1 件目の成功，2 件目の結果未確認，残りの未実行を区別する．                                  | [handleRemoveVideosFromPlaylist](../../../test/integration/tools/removeVideosFromPlaylist/handleRemoveVideosFromPlaylist.test.ts)                                                                                                   |
| `update-playlist`             | 原文・訳の編集で SDK が送った本文と回数を確かめる．説明の消去や原文と訳の入れ替えでは，応答で空の説明が省略されても，他の文言や言語が失われていないことを確かめる． | [updatePlaylist](../../../test/integration/youtubeDataApi/playlists/updatePlaylist.test.ts)，[matchesPlaylistUpdateText](../../../test/unit/youtubeDataApi/playlists/matchesPlaylistUpdateText.test.ts)                             |
| `delete-playlist`             | 同名の 2 件から指定されたリスト ID だけを削除する．対象を所有していないときは DELETE を送らず，送信後に応答が失われたときは再送しない．                             | [handleDeletePlaylist](../../../test/integration/tools/deletePlaylist/handleDeletePlaylist.test.ts)                                                                                                                                 |
| `list-channel-playlists`      | API キーで公開分だけを読み，空の途中ページと末尾を区別する．ハンドルに対応するチャンネルがない場合は `3235` を返す．                                                | [handleListChannelPlaylists](../../../test/integration/tools/listChannelPlaylists/handleListChannelPlaylists.test.ts)，[fetchChannelIdForHandle](../../../test/integration/youtubeDataApi/channels/fetchChannelIdForHandle.test.ts) |

[再生リスト管理の E2E テスト](../../../test/e2e/playlistManagement.test.ts) は，ビルド済みのサーバーを stdio と HTTP で起動します．
HTTP ではプロトコルの `2025-11-25` と `2026-07-28` の両方を使用します．
YouTube の応答を返すローカルの試験環境で要求を記録し，どの変更が送信され，失敗時に MCP クライアントへどの結果が届くかを確認します．

2026 年 12 月 4 日・5 日の実機試験では，選んだ収録項目を外した後の残りの項目，同名リストの片方を削除した後のもう一方のリスト，
限定公開に変えた後の原文と訳の説明を，それぞれ別の読み取りで確認しました．
読み取り専用の連携では，本人のリストを取得でき，編集・削除・収録項目の取り外しはどれも YouTube Data API への要求が 0 回で `3233` を返しました．
ポッドキャストが有効なリストの公開範囲を変えても有効設定が保たれることは，SDK の結合テストで確認しました．
実機では準備に必要なカバー画像の登録を YouTube が拒否したため，この条件は未確認です．

## コメント取得と収録項目移動のテスト

[OAuth クライアントのテスト](../../../test/integration/auth/channelAccess/createActiveChannelClientProvider.test.ts) は，
トークン更新後とチャンネル切替時のコメント取得権限を検証します．
[登録したコメントツールのテスト](../../../test/integration/tools/commentPagination/registerCommentListings.test.ts) は，
親 ID で返信を取得し，親と返信を個別のカーソルで再開します．
[移動ハンドラーのテスト](../../../test/integration/tools/movePlaylistItem/handleMovePlaylistItem.test.ts) は，
送信した項目 ID と，選択変更・手動順を求める拒否・応答喪失時の結果を検証します．

[E2E テスト](../../../test/e2e/commentListingsAndMove.test.ts) は，両方のシナリオを標準入出力，
状態を持つ HTTP（`2025-11-25`），状態を持たない HTTP（`2026-07-28`）で実行します．
ローカルの模擬 API を使い，除外後に空でも続きがあるページ，空の最終ページ，コメント無効，取得中のチャンネル切替を検証します．
模擬 API の受信履歴では，範囲外への移動は更新 0 回，送信後の応答喪失やキャンセルを含む各移動要求は更新 1 回であることを確認します．

### 2026 年 12 月 7 日の実機試験

- WSL2 と Windows の双方で 14 ツールを列挙しました．
  WSL2 は保管庫の施錠（`3203`）で停止したため，認可が必要な取得と移動には Windows の連携済みチャンネルを使いました．
  公開動画 2 本とチャンネル指定で親 ID を照合し，返信の続き，投稿チャンネル自身の返信，空の最終ページ，コメント無効（`3013`）を確認しました．
- 時系列順の 20 件・100 件では，ID・順序・本文・高評価数が公式 API と一致しました．
  関連度順は同じ閲覧チャンネルの OAuth で取得した 100 件の順序と本人評価を照合しました．
  Inspector CLI 2.16.0 でも両方の件数で順序と全文が一致し，100 件の中には最長 856 文字の本文と改行を含む本文 8 件がありました．
- 専用の非公開リストに動画 A・B・A を収録し，2 回目に収録した A を 1・3・3 番目へ移すと，いずれも `moved` になりました．
  4 番目への移動は `notExecuted`（`3311`）になりました．
  毎回の再取得で全 3 件とほかの 2 件の相互順序を確認し，最後に検証用リストを削除しました．

事前に本人評価が分かるコメント，限定公開・メンバー限定動画，保留中の返信，手動順以外のリストは実機では未検証です．
対話クライアントの画面上の表示上限も未確認です．
手動順を求める拒否，送信後の応答喪失と更新回数は，ローカルの E2E テストで確認しています．

## コメント書き込みのテスト

開発版の自動テストは，実アカウントに接続せず，事前照会と書き込みの回数を分けて確認します．

| 対象                                                                                           | 確認すること                                                                                |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [連携一覧](../../../test/unit/tools/listConnectedChannels/handleListConnectedChannels.test.ts) | 未連携，50 件の境界，名前の欠損，部分失敗，保管庫の再読                                     |
| [送信準備](../../../test/integration/tools/commentWrite/prepareCommentWrite.test.ts)           | 受付時の名義，動画・スレッド・親・返信の対応，投稿者，操作可否．中止したときは書き込み 0 回 |
| [送信と応答](../../../test/integration/youtubeDataApi/comments/sendCommentWrite.test.ts)       | 送信直前の切り替えでは送信 0 回，送信後の拒否・通信断では 1 回．再送・削除後の再取得は 0 回 |
| [サーバー](../../../test/integration/server/createMcpServer.test.ts)                           | 未連携で 26 本の登録順・注釈を確認し，公開スキーマと実際の受理・拒否，終了時の中断を照合    |

[ビルド済みサーバーのテスト](../../../test/e2e/commentWrites.test.ts) は，
stdio と Streamable HTTP（`2025-11-25`・`2026-07-28`）で同じ 2 場面を実行します．
[模擬 Google 応答](../../../test/fixtures/commentWriteE2eGoogle.ts) にはテスト専用の名義と本文を使います．

1. 連携一覧で確認した名義で親を投稿し，親一覧の ID で返信します．
   保留中の返信が公開一覧に出ないことを確認し，作成結果の ID で返信と親をそれぞれ編集・削除します．
2. 名前照会の部分失敗，受付時と送信直前の名義変更，他人の投稿，拒否，通信断，中断を再現します．
   `isError` と JSON テキスト・構造化結果を照合します．
   終了後の要求履歴で再送がなく，ログに本文・原文・認証情報・通信例外の識別文字列がないことを確認します．

### 実機受入の手順

以下は実機での確認項目です．
検証を許可された名義・動画・本文・削除対象に限定します．
確認日・対象コミット・通信方式を記録し，名義や動画は別名で区別します．
認証情報や他人の本文は記録しません．

1. 2 チャンネルの名前・ID・選択を確認します．
   端末で切り替えた後，元の名義を指定して `3237` と書き込み 0 回を確認します．
2. 別チャンネルの検証動画に親を投稿し，自分の動画の質問に返信します．
   名義・宛先・作成 ID・原文・公開状況と，事前照会・書き込みの回数を照合します．
3. 親と返信をそれぞれ編集・削除し，別端末での変更後の ID，空白・改行，削除応答の HTTP 状態を確認します．
   別名義の投稿に対しては，動画所有者でも `3602` で止まり投稿が残ることを確かめます．
4. 投稿制限での拒否と，作成後の公開保留を別々に確認します．
   保留中は公開一覧に現れないことを確認します．
5. 別の検証用の親に別名義で返信を付け，親だけを削除します．
   削除前後の表示と API 取得結果を名義別に記録し，見えなくなっただけで返信自体が削除されたとは判断しません．
   再取得は試験側で行います．

メンバー限定動画は環境がある場合だけ名義ごとの投稿・返信を試します．
確認できなかった項目は理由とともに未検証と記録します．

## 字幕一覧と本文のテスト

`list-video-subtitles` と `get-video-transcript` は，自動テストでは実際の YouTube に接続しません．
たとえば投稿者字幕に対応形式がない場合も，固定した応答で取得可否と選択結果を再現します．

| 検証範囲                                                                                                                                                               | 確認する内容                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| [選択](../../../test/unit/tools/getVideoTranscript/decideSubtitleSelection.test.ts) と [取得](../../../test/unit/tools/getVideoTranscript/fetchVideoSubtitles.test.ts) | 希望順，地域・文字体系，種類，取得不能と情報不足，音声言語の照会回数，選択後の失敗                                             |
| [メモリ上の MCP 接続](../../../test/integration/tools/registerVideoSubtitles.test.ts)                                                                                  | 外部コマンドと API の結果を固定し，一覧，本文，`3119` の JSON とエラー判定，続きの時刻・連結，中断と後始末，ログへの混入を検査 |
| [stdio と HTTP](../../../test/e2e/http.test.ts)                                                                                                                        | ビルド済みサーバーの Tool 公開定義，動画参照の誤り，初回条件と続きの混在，無効なカーソル                                       |

実機では Google 未連携で通常の公開動画，ショート動画，処理済みの配信アーカイブを使います．
一覧を実際の字幕情報と照合し，投稿者による翻訳を残して自動翻訳を除外できるか調べます．
動画だけの指定と，言語・種類の指定で本文を取得し，言語・種類・発言時刻を最終ページまで確認します．
一致しない条件では `3119` の全一覧を確認します．
処理段階のログで，一覧と `3119` では本文を取得せず，続きでは外部照会を行わないことを確かめます．
外部サービスの失敗と再試行の結果は分けて記録します．

## 動画解析のテスト

v1.4.0 で加わった `analyze-video` について，テストと実装の対応を示します．
自動テストは Gemini Developer API に要求を送りません．
Gemini の応答は，テストが用意した解析器か，ローカルの模擬 API が返します．

| 確認する動作                                                             | 対応するテスト                                                                                                                                                             |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 回に解析できる長さの見積もり，解析範囲の決定，2 秒未満の残りの扱い     | [analysisLimits](../../../test/unit/tools/analyzeVideo/analysisLimits.test.ts)，[resolveAnalysisRange](../../../test/unit/tools/analyzeVideo/resolveAnalysisRange.test.ts) |
| キーがないときと範囲が不正なときに Gemini を呼ばないこと，時間切れと中止 | [handleAnalyzeVideo](../../../test/unit/tools/analyzeVideo/handleAnalyzeVideo.test.ts)                                                                                     |
| キーがあるときだけ起動時に解析器を 1 回生成すること                      | [runApplication](../../../test/unit/runtime/runApplication.test.ts)                                                                                                        |
| SDK が送る要求の本文                                                     | [buildAnalysisRequest](../../../test/integration/gemini/buildAnalysisRequest.test.ts)                                                                                      |
| 応答と回答，根拠の時刻の検証，トークン数の読み取り                       | [parseAnalysisResponse](../../../test/unit/gemini/parseAnalysisResponse.test.ts)，[readAnalysisUsage](../../../test/unit/gemini/readAnalysisUsage.test.ts)                 |
| HTTP の状態と理由による分類，ログに残す原因からの本文とキーの除外        | [classifyGeminiError](../../../test/integration/gemini/classifyGeminiError.test.ts)                                                                                        |
| キー・送信先・API の版の固定，SDK のデバッグ出力の無効化                 | [createGeminiClient](../../../test/integration/gemini/createGeminiClient.test.ts)                                                                                          |
| 再試行しない送信，完了ログのトークン数，ログからのキーと本文の除外       | [createGeminiVideoAnalyzer](../../../test/integration/gemini/createGeminiVideoAnalyzer.test.ts)                                                                            |
| Tool の公開定義，入力の検証，中止の受け渡し                              | [registerAnalyzeVideo](../../../test/integration/tools/analyzeVideo/registerAnalyzeVideo.test.ts)                                                                          |

[E2E テスト](../../../test/e2e/analyzeVideo.test.ts) は，ビルド済みのサーバーを子プロセスで起動し，
標準入出力，状態を持つ HTTP（`2025-11-25`），状態を持たない HTTP（`2026-07-28`）で呼びます．
[geminiHttpServer.ts](../../../test/fixtures/geminiHttpServer.ts) は Gemini の送信先として働くローカルの HTTP サーバーで，届いた要求を記録します．
[geminiAnalyzerFactory.ts](../../../test/fixtures/geminiAnalyzerFactory.ts) は，子プロセスの `runApplication` に，この送信先を使う解析器の生成関数を渡します．
模擬 API の URL がないままキーが子プロセスに届くと生成関数が例外を投げ，起動を止めるため，テストから本物の Gemini へは送られません．
E2E では，キーのない起動での一覧と `3401`，返った範囲から続けて 2 回で解析すること，Gemini を呼ぶ前の失敗，
HTTP 401・429・500 を再試行せずに分類すること，クライアントの中止で Gemini への要求も中止されることを確かめます．

### 2026 年 12 月 11 日の実測と受入

Gemini の実 API で，`gemini-3.5-flash-lite` と `gemini-4-hydrogen` について，画質と fps ごとのトークン数，応答時間，根拠の時刻，エラーの応答を測りました．
この結果から，既定のモデル，1 回に解析できる長さの見積もりと上限，`ultra_high` の除外，エラーの分類を決めました．

続いて，既定のモデルと有料枠のキーで，公式の TypeScript MCP SDK の `Client` を使うスクリプトから，
Streamable HTTP と stdio の `analyze-video` を呼んで確かめました．

- 8 問の質問集のすべてで，根拠の場面が想定した場面と重なりました．
  長い講義を 4 回に分けた呼び出しでは，各回の `analyzedRange` の終わりが次の回の開始と一致しました．
- 既定の設定で 900 秒を解析した入力は，見積もりより約 0.5% 多くなりました．
  fps が 1 より大きい設定では，2〜7% 多くなりました．
- `2001`，`2003`，`3005`，`3401`，`3402`，`3405`，`3406` と，`ultra_high` を MCP SDK の入力検証が拒否することを確かめました．
  `3005` と `3401` は Gemini を呼ばずに返り，キーがないときや無効なときも `get-video-info` は成功しました．
- 5 秒後の中止では，`tool.completed` と `gemini.analysis.completed` の両方に `outcome: cancelled` が記録されました．
- YouTube の長さが再生ページの表示より 1 秒長い 2 本の動画で，最後の 1 秒から始まる区間を Gemini が 400 で拒否しました．
  2 秒未満の残りを同じ範囲に含める変更の後は，以前なら最後の 1 秒だけが続きに残る範囲を，動画の終わりまで 1 回で解析できることを stdio で確かめました．

次の条件は実機では確かめていません．

- 限定公開の動画
- 実 API での時間切れ（`3407`）．期限の判定は自動テストで確かめています
- 有料枠のキーでの要求数の上限（`3404`）．無料枠の 1 日の上限には，測定の途中で達しました
- 受入用のスクリプト以外の MCP クライアント

## 公開検索のテスト

`search-youtube` の自動テストは固定した応答を使います．
検索結果が日々変わる実 API では，指定した条件の受理，ページ送り，動画 ID の引き渡しを確認します．

| 確認する動作                                                                 | 対応するテスト                                                                                                                                                                             |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 初回の条件，専用条件からの種類の決定，続きの復元と拒否                       | [resolveSearchPageRequest](../../../test/unit/tools/searchYoutube/resolveSearchPageRequest.test.ts)，[searchCursorCodec](../../../test/unit/tools/searchYoutube/searchCursorCodec.test.ts) |
| 3 種類の候補の混在，欠損値，識別できない行，送信内容と利用枠超過             | [parseSearchResponse](../../../test/unit/youtubeDataApi/search/parseSearchResponse.test.ts)，[fetchSearchPage](../../../test/integration/youtubeDataApi/search/fetchSearchPage.test.ts)    |
| ハンドル照会が初回だけであること，空の中間ページ，照会中・検索中の中止       | [handleSearchYoutube](../../../test/integration/tools/searchYoutube/handleSearchYoutube.test.ts)                                                                                           |
| 入出力スキーマ，読み取り専用の注釈，SDK の入力エラーと `2014`・`2015` の区別 | [registerSearchYoutube](../../../test/integration/tools/searchYoutube/registerSearchYoutube.test.ts)                                                                                       |

[検索の E2E テスト](../../../test/e2e/searchYoutube.test.ts) は，ビルド済みサーバーを stdio と Streamable HTTP で起動します．
それぞれ MCP `2025-11-25` と `2026-07-28` で初回と続きの検索ページを取得し，`structuredContent` と `content[0].text` の JSON を照合します．
続いて動画の `id` を `get-video-info` に渡したときだけ，動画詳細の要求が届くことを確認します．

### 2026 年 12 月 14 日の実機受入

21:17 JST に，WSL2 の Node.js 24.22.3 で `76d6efe` に公開検索の登録を加えた v1.6.0 開発版を検証しました．
TypeScript MCP SDK のクライアントから `dist/src/index.js` に stdio（MCP `2026-07-28`）で接続しました．
Google 連携を使わず，サーバーの YouTube API キーだけで次の結果を得ました．

| 入力と操作                                                                    | 結果                                                                                                                                                |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `q` に「京都散歩」を指定し，次に `cursor` だけを指定                          | 初回は動画 49 件とチャンネル 1 件，続きは動画 48 件とチャンネル 2 件．種類・ID・URL が対応し，続きの動画 1 件の ID が `get-video-info` の結果と一致 |
| `order` に `date` だけを指定                                                  | 動画 50 件                                                                                                                                          |
| `channel` に `https://www.youtube.com/@YouTube`，`eventType` に `live` を指定 | ハンドル照会後にチャンネル ID と配信条件で検索し，0 件で成功．続きなし                                                                              |
| `location` に `34.9858,135.7588`，`locationRadius` に `5km` を指定            | 動画 50 件                                                                                                                                          |

送信した HTTP 要求をメソッド別に数えると，`search.list` は 5 回，`channels.list` と `videos.list` は各 1 回でした．
再生リストを含む混在ページ，応答の欠損，利用枠超過，HTTP 接続での検索は自動テストで確認しました．

## チャンネル詳細と登録先のテスト

[個別の登録テスト](../../../test/integration/tools/registerChannelSubscriptions.test.ts) は，
Tool を 1 本ずつ登録し，SDK が不正な入力を認可取得や通信の前に拒否することを確認します．
正常な入力では，API キーと読み取り認可の使い分け，本人の再照合，構造化結果と JSON テキストの一致を検査します．

[ビルド済みサーバーのテスト](../../../test/e2e/channelSubscriptions.test.ts) では，stdio と Streamable HTTP で，
それぞれ MCP `2025-11-25` と `2026-07-28` を使います．
[模擬 Google 応答](../../../test/fixtures/channelSubscriptionsGoogle.ts) は個人用と仕事用で登録先を変えます．
公開検索から詳細取得，使用先の変更，一覧の続き，登録確認までをつなぎ，変更前のカーソルを拒否することを確かめます．
失敗時には，正常な該当なし，部分結果，本体なしのエラーを区別します．
ハンドルの取得中と登録照会の 2 ページ目で中止し，後続の要求とログへの入力・認証情報の露出がないことも確認します．

### 実際の登録先で確認する範囲

登録・解除は行わず，開発版で使用先が異なる 2 件を選び，既知の登録状況と比較します．
3 種類の並び順を小さいページで確認し，同じ相手への個別照会と一括照会で登録先 ID と登録 ID が一致することを確かめます．
2026-12-20 の Windows での確認では，50 件中 25 件が登録済みで，残り 25 件は未登録でした．
使用先の選択はメモリ内で切り替えました．

登録先が 1,000 件を超える環境では，報告総数，最終ページ，一覧外の登録先の指定照会を別途確認します．
今回は該当する実機環境がなく，この範囲は未検証です．
[一覧の結合テスト](../../../test/integration/tools/listMySubscriptions/handleListMySubscriptions.test.ts) で
総数 1,500 件のうち 1,000 件で一覧が終わる応答を再現します．
[登録確認の結合テスト](../../../test/integration/tools/checkMySubscriptions/handleCheckMySubscriptions.test.ts) では，
一覧に出なかった登録先を直接照会し，登録済みと判定できることを検査します．

## ケースの説明定義

ケース名・条件・期待する振る舞いの説明は，1 テストファイルに対応する定義を 1 ファイルにまとめます．
入力値・比較に使う期待値・mock・検証処理は，各 `*.test.ts` に置きます．
説明定義は `test/cases/` 以下でテスト本体の配置に合わせます．
例えば `test/unit/lib/message.test.ts` の説明は，
[test/cases/unit/lib/message.ts](../../../test/cases/unit/lib/message.ts) に置きます．

| 分類 | 個別の説明定義            | 分類全体の集約入口                                              |
| ---- | ------------------------- | --------------------------------------------------------------- |
| 単体 | `test/cases/unit/`        | [test/cases/unit.ts](../../../test/cases/unit.ts)               |
| 結合 | `test/cases/integration/` | [test/cases/integration.ts](../../../test/cases/integration.ts) |
| E2E  | `test/cases/e2e/`         | [test/cases/e2e.ts](../../../test/cases/e2e.ts)                 |

個別ファイルは `testFile` と `cases` を持つ `CaseSuite` を公開します．
`testFile` は対応するテスト本体のパスであり，説明定義のパスではありません．
`as const satisfies CaseSuite` で形式を確認し，ケース名やパターン名の具体的な型を保持します．
説明定義が読み込むのは共通型だけで，Vitest・テスト本体・製品コードは読み込みません．

各ケースは固定の `id`，英語の `title`・`condition`・`expectedResult` を持ちます．
`expectedResult` は期待する振る舞いの説明文であり，`expect` へ渡す実行用の期待値とは別です．
通常のテストは対応する個別定義を直接 import し，`caseTitle` で定義を参照します．
実行結果にも固定 ID を表示します．

例えば `messageSuite.cases.repeatedParameters` は，固定 ID `unit.message.repeatedParameters` を持ちます．
`caseTitle` はこの ID と `title` から `[固定 ID] 名称` の文字列を作り，テスト本体が `it` の名前へ渡します．
このケースでは `formatMessage` を実行し，繰り返す変数の展開と，未指定の変数・変数のない本文の保持を検証します．
説明定義は検証する条件と振る舞いを記し，実際の入力文字列と比較する期待値はテスト本体が持ちます．

`it.each` の共通説明は検証項目へ，パターン固有の説明は `patterns` へ記載します．
`caseRows` は定義とテスト内の実行データを同じキーで結び付け，パターンの欠落・余分なキーを検出します．
表示順や説明文を変える場合もキーを維持すると，ケースの ID は変わりません．
テストを別ファイルへ移す場合も ID を維持し，移動先の説明定義へ移して `testFile` を合わせます．
追加例は [message.test.ts](../../../test/unit/lib/message.test.ts) と，対応する個別定義を参照してください．
[vitest.config.mjs](../../../vitest.config.mjs) では，`it.each` へ渡す名前の省略を無効にし，実行結果へ固定 ID と名称を完全に残します．

分類別の集約入口は個別定義を明示的に import し，オブジェクトの記載順で一覧の順序を定めます．
新しいテストファイルを追加するときは，対応する個別定義を作り，所属分類の集約入口にも登録します．
全分類の入口は [test/cases/index.ts](../../../test/cases/index.ts) です．
[helpers.ts](../../../test/cases/helpers.ts) の `listCases` は，テストを起動せず，パターンごとの説明一覧を返します．
一覧生成・照合・翻訳と，全件を検査する `catalog.test.ts`・`render.test.ts` は，この集約入口を使用します．
この 2 テストも自分自身の説明は個別定義から読み，検査対象の全件データを `testCases` から読みます．
説明文と実際の検証内容の意味が一致することは，テスト変更時に併せてレビューします．

## ケース定義と登録済みテストの照合

説明定義の ID と，Vitest に登録されたテストの ID・ファイル配置を照合します．
ケース全体の登録漏れに加え，`it.each` の各パターンも既存の固定 ID で確認します．

```bash
npm run test:cases:check
```

この npm コマンドに追加する引数やオプションはなく，単体・結合・E2E の全分類を対象とします．
内部では tsx に `--conditions=development` を渡し，スクリプトと収集するテストがソースを参照するようにします．
ID のないテスト，未定義・未登録の ID，重複，定義と異なるファイル配置があると，問題を表示して終了コード 1 で終了します．
収集中のエラーや登録件数 0 件も失敗とし，一致した場合は件数を表示して終了コード 0 で終了します．

Vitest は import・`setupFiles` で指定したファイル・`describe` などの登録処理を評価します．
`it` の検証用の関数や，`beforeAll`・`beforeEach` などに登録した前後処理の関数は実行しません．
`skip`・`todo` は登録済みとして照合し，実行対象を限定する `.only` はエラーにします．
テスト名の先頭にある `[固定 ID]` は，このリポジトリの規約です．
[check-test-cases.ts](../../../scripts/check-test-cases.ts) が登録一覧を取得し，
[check.ts](../../../scripts/test-cases/check.ts) の `checkCaseRegistrations` が定義との対応を検査します．

この照合は `npm run check` に含まれ，ローカルと CI の両方で実行されます．
検証処理の成否は `npm test` で確認し，説明文と検証内容の意味の一致はレビューで確認します．

## ケース一覧の生成

リポジトリのルートで次を実行すると，説明定義から英語の Markdown 表と CSV を生成します．
テストや MCP サーバーは起動しません．

```bash
npm run test:cases:export
```

出力先はリポジトリ内の `.cache/test-cases/en/` です．
この npm コマンドに追加する引数やオプションはありません．
内部では tsx に `--conditions=development` を渡し，開発用の解決条件で実行します．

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
