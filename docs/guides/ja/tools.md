# YouTube MCP Server の Tool リファレンス

[English](../tools.md)

v1.9.0 では，stdio と Streamable HTTP のどちらでも 26 本の Tool を利用できます．
[字幕の一覧](#list-video-subtitles) を調べたり，言語と種類を指定して [字幕本文](#get-video-transcript) を取得したりできます．
サーバーの起動には YouTube Data API の API キー（`YOUTUBE_API_KEY`）が必要です．
`analyze-video` を使うには，Gemini API キー（`YOUTUBE_MCP_GEMINI_API_KEY`）も必要です．
Google 連携前でも，すべての Tool が一覧に表示されます．
読み取り専用の連携でも，使用中のチャンネルの詳細や登録先，再生リストを取得できます．
コメントの取得・書き込みと再生リストの変更には，使用中のチャンネルの読み書き権限（`youtube.force-ssl`）が必要です．
すでに同じ権限が有効なら，その連携を引き続き使えます．
[導入手順](../../../README.ja.md)・[Google との連携手順](./connections.md)

| したいこと                                               | Tool                          | 必要な Google 連携の権限                                                   |
| -------------------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------- |
| 公開動画のタイトル・説明・長さなどを調べる               | `get-video-info`              | 不要                                                                       |
| 公開動画の字幕の言語・種類・取得可否を調べる（v1.9.0）   | `list-video-subtitles`        | 不要                                                                       |
| 公開動画の既存字幕と発言時刻を調べる                     | `get-video-transcript`        | 不要                                                                       |
| 自分のチャンネルが所有する非公開を含む再生リストを探す   | `list-my-playlists`           | 読み取り                                                                   |
| ID・URL が分かる通常の再生リストを読む                   | `list-playlist-items`         | API キーで読めるリストは不要．チャンネルが閲覧できる非公開リストは読み取り |
| 自分のチャンネルの「高く評価した動画」を読む             | `list-my-liked-videos`        | 読み取り                                                                   |
| 自分のチャンネルに空の再生リストを作る                   | `create-playlist`             | 書き込み                                                                   |
| 自分の再生リストまたは「高く評価した動画」に追加する     | `add-videos-to-playlist`      | 書き込み                                                                   |
| 指定したチャンネルの公開リストを探す                     | `list-channel-playlists`      | 不要                                                                       |
| 自分の通常のリストから選んだ収録分を外す                 | `remove-videos-from-playlist` | 書き込み                                                                   |
| 自分のリストの原文・訳・公開範囲を編集する               | `update-playlist`             | 書き込み                                                                   |
| 自分が作成したリスト全体を削除する                       | `delete-playlist`             | 書き込み                                                                   |
| 動画またはチャンネルの公開済み親コメントを読む（v1.3.0） | `list-comment-threads`        | `youtube.force-ssl`                                                        |
| 親コメントの公開済み返信を読む（v1.3.0）                 | `list-comment-replies`        | `youtube.force-ssl`                                                        |
| 自分の手動順リスト内で選んだ収録分を移動する（v1.3.0）   | `move-playlist-item`          | 書き込み                                                                   |
| 公開動画の映像と音声について Gemini に質問する（v1.4.0） | `analyze-video`               | 不要（Gemini API キーが必要）                                              |
| 公開動画・チャンネル・再生リストを検索する（v1.6.0）     | `search-youtube`              | 不要                                                                       |
| 連携済みチャンネルと使用中の投稿名義を確認する（v1.7.0） | `list-connected-channels`     | 未連携なら空の一覧                                                         |
| 指定したチャンネルの公開詳細を調べる（v1.8.0）           | `get-channel-info`            | 不要                                                                       |
| 使用中のチャンネルの詳細を調べる（v1.8.0）               | `get-my-channel-info`         | 読み取り                                                                   |
| 使用中のチャンネルの登録先を一覧する（v1.8.0）           | `list-my-subscriptions`       | 読み取り                                                                   |
| 指定した相手への登録状況を確認する（v1.8.0）             | `check-my-subscriptions`      | 読み取り                                                                   |
| 動画に親コメントを投稿する（v1.7.0）                     | `post-comment`                | 投稿名義の `youtube.force-ssl`                                             |
| 親コメントに返信する（v1.7.0）                           | `reply-to-comment`            | 投稿名義の `youtube.force-ssl`                                             |
| 自分の親コメントまたは返信の本文を編集する（v1.7.0）     | `update-comment`              | 投稿名義の `youtube.force-ssl`                                             |
| 自分の親コメントまたは返信を削除する（v1.7.0）           | `delete-comment`              | 投稿名義の `youtube.force-ssl`                                             |

たとえば「自分の『勉強用』リストから，お茶のいれ方を説明した動画とその発言時刻を教えて」という依頼には，次の順で使えます．

1. `list-my-playlists` で「勉強用」を見つけ，その `playlistId` を取得します．
2. その ID を `list-playlist-items` に渡し，収録動画の `videoId` を取得します．
3. 取得した ID で `get-video-info` を呼び，タイトルや説明から動画を選びます．
4. 選んだ動画に字幕があれば，`get-video-transcript` で発言と時刻を確認します．
5. 字幕では分からない手元の動作などは，選んだ動画を `analyze-video` に渡して確かめます．

高評価動画を 2 本選んで保存する場合は，`list-my-liked-videos` で動画 ID を取り出し，`create-playlist` にタイトルを渡します．
返ったリスト ID と 2 本の動画 ID を `add-videos-to-playlist` に渡します．
両方の結果が `added` になったことを確認し，返った `playlistUrl` を開くと収録内容を確かめられます．

## 入出力例の読み方

以下の入力例は，各 Tool に渡す引数オブジェクトです．
ID・動画情報・字幕・回答・カーソルの値は説明用です．
stdio と Streamable HTTP のどちらの接続でも，同じ引数を使えます．

Tool がデータを返すときは `structuredContent` に結果が入り，`content[0].text` にも同じデータの JSON 文字列が入ります．
`get-video-info` では，後述のとおり `structuredContent` の外側の形がプロトコル版によって変わります．
`isError` は呼び出し全体の成否です．
途中で止まった書き込みでは，`isError: true` でも結果本体を読めます．
結果本体を返せない場合は `content[0].text` に説明と `[番号]` が入ります．
入力スキーマに合わず MCP SDK が拒否した要求には，サーバー独自のエラー番号は付きません．
[エラー番号と対処](./errors.md)

## search-youtube

Google 連携なしで公開動画・チャンネル・再生リストを検索できます．
サーバーの YouTube Data API キーを使い，1 回の呼び出しで 1 ページを取得します．
たとえば，次の入力は「お茶」で 3 種類をまとめて検索し，最大 3 件を要求します．

```json
{ "q": "お茶", "pageSize": 3 }
```

候補は YouTube が返した順に `items` に並びます．
次は 3 種類が混在するページの例です．

```json
{
  "items": [
    {
      "type": "video",
      "id": "abcdefghijk",
      "url": "https://www.youtube.com/watch?v=abcdefghijk",
      "title": "お茶のいれ方",
      "description": "",
      "channelId": "UCabcdefghijklmnopqrstuv",
      "channelTitle": "お茶の時間",
      "publishedAt": "2026-11-20T00:00:00Z",
      "liveBroadcastContent": "none",
      "thumbnails": {
        "medium": { "url": "https://example.com/tea.jpg", "width": 320, "height": 180 }
      }
    },
    {
      "type": "channel",
      "id": "UCabcdefghijklmnopqrstuv",
      "url": "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv",
      "title": "お茶の時間",
      "description": null,
      "channelId": "UCabcdefghijklmnopqrstuv",
      "channelTitle": "お茶の時間",
      "publishedAt": null,
      "liveBroadcastContent": null,
      "thumbnails": {
        "default": { "url": "https://example.com/channel.jpg", "width": null, "height": null }
      }
    },
    {
      "type": "playlist",
      "id": "PL-tea",
      "url": "https://www.youtube.com/playlist?list=PL-tea",
      "title": "お茶の基本",
      "description": "お茶の選び方といれ方",
      "channelId": "UCabcdefghijklmnopqrstuv",
      "channelTitle": "お茶の時間",
      "publishedAt": null,
      "liveBroadcastContent": null,
      "thumbnails": {}
    }
  ],
  "regionCode": "JP",
  "pageInfo": { "totalResults": 120, "resultsPerPage": 3 },
  "nextCursor": "next-search-page"
}
```

### 候補を選んで続きを読む

各候補の `type` は種類，`id` は候補自身の ID，`url` は YouTube で開ける URL です．
`channelId` は投稿元の ID です．
たとえば 1 件目の動画の長さを調べるには，`id` の `abcdefghijk` を次の節の `get-video-info` に渡します．

| `type`     | 次にしたいこと       | `id` の渡し先                                                        |
| ---------- | -------------------- | -------------------------------------------------------------------- |
| `video`    | 動画の詳細を調べる   | [get-video-info](#get-video-info) の `videos` 配列の各要素の `video` |
| `channel`  | 公開詳細を取得する   | [get-channel-info](#get-channel-info) の `channels` 配列の要素       |
| `channel`  | 公開再生リストを探す | [list-channel-playlists](#list-channel-playlists) の `channel`       |
| `playlist` | 収録動画を読む       | [list-playlist-items](#list-playlist-items) の `playlist`            |

タイトル・説明文・投稿元の ID と名前・公開日時・配信状態が不明な場合は，該当するキーに `null` が入ります．
空の説明文は `""` のままです．
`thumbnails` はサイズ名ごとに画像 URL と幅・高さを持ち，不明な寸法は `null`，画像がなければ全体が `{}` です．
`regionCode` は応答の視聴国，`pageInfo.totalResults` は全体の概算件数，`pageInfo.resultsPerPage` はこのページについて API が返した件数です．
これらの値も不明なら `null` です．

`items` が空でも，`nextCursor` が文字列なら続きがあります．
同じ Tool の `cursor` に，直前のページで得た文字列だけを渡します．
例の `next-search-page` は仮の値です．
そのまま渡すと `2015` になるため，実際の `nextCursor` の値に置き換えてください．

```json
{ "cursor": "next-search-page" }
```

カーソルには初回の検索条件・件数と次ページの位置が含まれます．
検索語や位置情報を読み取れるため，共有やログへの記録は避けてください．
`nextCursor` が `null` なら最終ページです．

### 初回の条件を指定する

検索語 `q`，種類 `types`，絞り込み条件，並び順 `order` のうち一つ以上を入力の直下に指定します．
空の入力や `pageSize` だけの入力には，YouTube を呼ぶ前に `2014` を返します．
`{"order":"date"}` だけでも新着順で検索できます．
字幕付きの動画を探すには，次のように字幕条件を使います．

```json
{ "q": "お茶のいれ方", "videoCaption": "closedCaption" }
```

`types` を省くと，動画専用の条件があれば動画だけ，`channelType` があればチャンネルだけを検索します．
専用の条件は値が `"any"` でも対象を限定します．
対象が矛盾すると [検索条件のエラー](./errors.md#search-youtube) になります．
`types` と `pageSize` 以外の引数は文字列です．
使わない引数は省略します．
`null` は指定できません．

| 引数                                | 指定する値                                                                                |
| ----------------------------------- | ----------------------------------------------------------------------------------------- |
| `q`                                 | 空白以外を含む語句．語句なしで探すときは省略                                              |
| `types`                             | `video`・`channel`・`playlist` から 1 種類以上．1 種類でも `["video"]` のように配列で指定 |
| `pageSize`                          | 1〜50 の整数．省略時は 50                                                                 |
| `channel`                           | 投稿元のチャンネル ID・`@ハンドル`・[チャンネル URL](#list-channel-playlists)             |
| `order`                             | `relevance`・`date`・`rating`・`viewCount`・`title`・`videoCount`                         |
| `regionCode`・`relevanceLanguage`   | 視聴国（例 `JP`，省略時は YouTube の既定）と優先言語（例 `ja`）                           |
| `publishedAfter`・`publishedBefore` | 公開日時の下限・上限．例 `2026-10-01T00:00:00+09:00`                                      |
| `safeSearch`・`topicId`             | 制限付きコンテンツの扱い（`none`・`moderate`・`strict`）とトピック ID                     |
| `channelType`                       | チャンネル専用．`any`・`show`                                                             |

以下は動画専用です．
たとえば，配信中の動画は `{"channel":"@lectures","eventType":"live"}` で探せます．
位置検索の半径には `m`・`km`・`ft`・`mi` の単位を使え，上限は 1,000 km です．

| 引数                                                              | 指定する値                                                                                    |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `eventType`                                                       | 配信状態．`none`・`upcoming`・`live`・`completed`                                             |
| `videoCaption`                                                    | 字幕．`any`・`closedCaption`・`none`                                                          |
| `location`・`locationRadius`                                      | 動画に登録された位置で絞る．緯度・経度（例 `34.9858,135.7588`）と半径（例 `5km`）を一緒に指定 |
| `videoDuration`                                                   | 長さ．`any`・`short`・`medium`・`long`                                                        |
| `videoDefinition`・`videoDimension`                               | 画質（`any`・`standard`・`high`）と映像形式（`any`・`2d`・`3d`）                              |
| `videoCategoryId`・`videoType`                                    | カテゴリ ID と作品種別（`any`・`movie`・`episode`）                                           |
| `videoLicense`                                                    | ライセンス．`any`・`youtube`・`creativeCommon`                                                |
| `videoEmbeddable`・`videoSyndicated`・`videoPaidProductPlacement` | 埋め込み可・YouTube 外で再生可・有料プロモーションあり．それぞれ `"any"` または `"true"`      |

## get-video-info

`videos` に 1〜50 件の配列を渡します．
各要素の `video` は動画 ID または動画 URL の文字列です．
1 本でも配列で指定し，同じ動画を複数回指定した場合はその分も 50 件に数えます．
次は 1 本の情報を既定の設定で取得する入力です．

```json
{ "videos": [{ "video": "abcdefghijk" }] }
```

出力の配列は入力の順序・件数・重複を保ちます．
各要素には元の入力文字列 `input`，動画情報 `result`，入力単位の失敗 `error` が必ず入ります．

```json
[
  {
    "input": "abcdefghijk",
    "result": {
      "videoId": "abcdefghijk",
      "title": "お茶のいれ方",
      "channelId": null,
      "channelTitle": null,
      "publishedAt": null,
      "durationSeconds": 90,
      "thumbnails": [],
      "normalizedVideoUrl": "https://www.youtube.com/watch?v=abcdefghijk",
      "statistics": { "viewCount": "100", "likeCount": null, "commentCount": null },
      "hasManualCaptions": true,
      "defaultLanguage": "ja",
      "defaultAudioLanguage": "ja",
      "liveStatus": "none",
      "liveStreamingDetails": {
        "scheduledStartTime": null,
        "actualStartTime": null,
        "actualEndTime": null
      },
      "description": "お湯の温度を説明します．",
      "descriptionTruncated": false,
      "retrievedAt": "2026-11-27T00:00:00.000Z"
    },
    "error": null
  }
]
```

MCP `2026-07-28` では `structuredContent` がこの配列です．
MCP `2025-11-25` では `structuredContent.result` にこの配列が入ります．
どちらの版でも `content[0].text` を JSON として読むと配列が得られます．

| 入力 1 件の状態                                                | `result` | `error`                                               |
| -------------------------------------------------------------- | -------- | ----------------------------------------------------- |
| 動画情報を取得できた                                           | 動画情報 | `null`                                                |
| YouTube API が正常に応答し，その動画を返さなかった             | `null`   | `null`                                                |
| 動画 URL・ID の形式，または API が返したその動画のデータが不正 | `null`   | 整数の `code` と文字列の `message` を持つオブジェクト |

同じ要求に取得できない動画があっても，他の動画の結果を読めます．
`result` と `error` が両方 `null` のとき，非公開・削除などの理由は判別できません．

### 返す情報を調整する

要求全体には `globalOptions`，動画ごとには `videos` の各要素の `localOptions` を指定できます．
項目ごとに個別設定，共通設定，既定値の順で適用します．

| 項目                  | 指定先     | 型・既定値と動作                                                                                      |
| --------------------- | ---------- | ----------------------------------------------------------------------------------------------------- |
| `descriptionMaxChars` | 個別・共通 | 整数．既定は 500．正数は見た目の文字数（書記素）の上限，`0` は説明文を省略，`-1` は全文               |
| `tags`                | 個別・共通 | 真偽値．既定は `false`．`true` なら投稿者のタグを文字列の配列で返し，タグがなければ `[]`              |
| `language`            | 共通のみ   | `ja` などの BCP 47 言語タグ．タイトルと説明の希望言語．省略時と登録済み翻訳がない場合は動画の既定言語 |

たとえば，次の呼び出しではタイトルと説明に日本語を希望し，この動画の説明文を全文取得します．

```json
{
  "videos": [{ "video": "abcdefghijk", "localOptions": { "descriptionMaxChars": -1 } }],
  "globalOptions": { "language": "ja" }
}
```

先ほどの出力例の `result` では `description` と `descriptionTruncated` の両方が入ります．
説明文を取得できなければ `null` と `false`，上限で短縮したときは短縮後の文字列と `true` です．
上限を `0` にしたときだけ，この 2 キーを省略します．
`tags` キーはタグを要求したときだけ含まれます．

動画情報のそれ以外のキーは必須です．
`videoId` は正規化した動画 ID，`normalizedVideoUrl` はその ID から作った標準の動画 URL です．
日時は UTC の ISO 8601 文字列で，`retrievedAt` は情報の取得時刻です．
公開日時 `publishedAt`，タイトル，チャンネル ID・名，長さ `durationSeconds`（秒），言語などは不明なら `null` です．
`statistics` の再生数・高評価数・コメント数は各キーが必須で，値は十進数字の文字列または `null` です．
`thumbnails` は候補ごとの `url` とピクセル単位の `width`・`height` を持つ配列で，寸法は不明なら `null`，候補がなければ `[]` です．
`hasManualCaptions` は投稿者字幕の有無を表す真偽値または `null` で，自動生成字幕の有無はこの値から判定できません．
`defaultLanguage` はタイトル・説明の既定言語，`defaultAudioLanguage` は音声の既定言語です．
`liveStatus` は `none`・`upcoming`・`live` または `null` です．
`liveStreamingDetails` の開始予定・実際の開始・終了は各キーが必須で，値は日時または `null` です．

## list-video-subtitles

ログインせずに視聴できる公開動画の字幕を，本文をダウンロードせずに調べます．
動画 ID または対応 URL を文字列の `video` だけで渡します．
投稿者字幕（`manual`）には投稿者による翻訳を含み，自動生成字幕（`automatic`）は元の言語だけを対象にします．
ライブチャットと YouTube の自動翻訳は両 Tool とも対象外です．

```json
{ "video": "abcdefghijk" }
```

この例では，英語と日本語を取得できる見込みがあります．

```json
{
  "videoId": "abcdefghijk",
  "subtitles": [
    {
      "language": "en",
      "subtitleType": "automatic",
      "status": "candidate",
      "unavailableReason": null
    },
    {
      "language": "fr",
      "subtitleType": "manual",
      "status": "unavailable",
      "unavailableReason": "noSupportedFormat"
    },
    { "language": "ja", "subtitleType": "manual", "status": "candidate", "unavailableReason": null }
  ]
}
```

`videoId` は正規化した動画 ID です．
`subtitles` には全件が入り，対象の字幕がなければ空配列で成功します．
各行の 4 キーは必須で，4 項目すべてが同じ行は 1 件にまとまります．

- `language` は言語タグの文字列で，不明なら `null` です．
- `subtitleType` は `manual` または `automatic` です．
- `status` が `candidate` なら `unavailableReason` は `null` です．
  実際のダウンロードは失敗することがあります．
- `status` が `unavailable` なら，時刻付き字幕形式の WebVTT がない場合は `noSupportedFormat`，
  WebVTT に取得先 URL がない場合は `missingDownloadUrl` が `unavailableReason` に入ります．

## get-video-transcript

ログインせずに視聴できる公開動画 1 本から，既存の字幕を動画の先頭からの秒数とともに取得します．
初回は文字列の `video` が必須です．
一覧を先に取得する必要はありません．
通常の動画，Shorts，処理が完了した配信アーカイブが対象です．

```json
{ "video": "abcdefghijk" }
```

次は 1 ページで完了する字幕の出力例です．

```json
{
  "videoId": "abcdefghijk",
  "language": "ja",
  "subtitleType": "manual",
  "segments": [{ "startSeconds": 0.5, "endSeconds": 2, "text": "湯を沸かします．" }],
  "nextCursor": null
}
```

各ページにこの 5 キーが必ず入ります．
例の発言は 0.5 秒から 2 秒までで，このページが最後です．
`language` は選んだ字幕の言語で，不明なら `null` です．
初回には `languages` と `subtitleType` をそれぞれ省略できます．
次の例では上の一覧から日本語の投稿者字幕を選びます．

```json
{ "video": "abcdefghijk", "languages": ["en", "ja"], "subtitleType": "manual" }
```

| `video` に加える条件          | 上の一覧から選ぶ字幕 | 選び方                                                 |
| ----------------------------- | -------------------- | ------------------------------------------------------ |
| なし                          | 日本語の投稿者字幕   | 取得候補のうち投稿者字幕を優先し，なければ自動生成字幕 |
| `"languages": ["en", "ja"]`   | 英語の自動生成字幕   | 言語の希望順を優先し，同じ希望順位なら投稿者字幕を優先 |
| `"subtitleType": "automatic"` | 英語の自動生成字幕   | 指定した種類だけが対象                                 |
| 上の例の両条件                | 日本語の投稿者字幕   | どの希望言語でも投稿者字幕だけが対象                   |

`languages` は BCP 47 言語タグの文字列を希望順に並べた空でない配列です．
表記を標準化して重複を除き，最初の位置を残します．
`en-GB` は `en-US` に一致しませんが，`["en-GB", "en"]` なら次に英語全般を探します．
文字体系も明記が必要で，繁体字の `zh-Hant` は `zh-TW` や簡体字の `zh-Hans` に一致しません．
異体表記や拡張を指定した場合はタグ全体の一致が必要です．
言語不明の字幕は言語指定時には選びません．
`subtitleType` は `manual` または `automatic` です．
空配列，配列でない言語指定，`en_US`，`und`，`null` や未知のキーは入力エラーになります．

言語指定がなく，同じ種類に異なる既知の言語が複数あれば，既定音声言語との完全一致，主言語の一致を順に優先します．
本文の初回に字幕情報を取り直すので，一覧の取得後に字幕が変わることがあります．
ダウンロードに失敗した場合は別の候補に切り替えません．

対象の字幕が 0 件なら `3109` です．
上の一覧で `"languages": ["fr"]` だけを指定すると，条件に合う取得候補がないため `3119` になります．
`isError: true` で，`structuredContent` とテキストの JSON に条件外も含む全一覧が入ります．

```json
{
  "videoId": "abcdefghijk",
  "error": { "code": 3119, "message": "No downloadable subtitles match the requested criteria." },
  "subtitles": [
    {
      "language": "en",
      "subtitleType": "automatic",
      "status": "candidate",
      "unavailableReason": null
    },
    {
      "language": "fr",
      "subtitleType": "manual",
      "status": "unavailable",
      "unavailableReason": "noSupportedFormat"
    },
    { "language": "ja", "subtitleType": "manual", "status": "candidate", "unavailableReason": null }
  ]
}
```

`segments` は字幕順の配列です．
正常な区間の `startSeconds`・`endSeconds` は数値，`text` は文字列です．
区間に異常がある場合も読めた値を残し，読めない値を `null`，理由をその区間の `error.message` に入れます．
ページの上限は JSON にしたページ全体で 50,000 書記素です．
長い本文を分割したときは，最後を含む各断片に元の時刻と `partial: true` が付きます．

`nextCursor` が文字列なら，同じ Tool に `cursor` だけを渡します．
`video` や希望条件は再指定せず，保存済みの同じ字幕の続きを読みます．
実際には `example-cursor` を直前に返った値に置き換えます．
`nextCursor` が `null` なら取得完了です．

```json
{ "cursor": "example-cursor" }
```

カーソルは，同じサーバープロセスが保持する字幕の続きを指します．
保存または最後の正常利用から 30 分経過した場合，サーバーの再起動時，保持上限（100 件・合計 64 MiB）による退避時には使えなくなります．
保存済み字幕を参照できないエラー `3117` を受けたら，元の `video` と希望条件で先頭から取得し直します．

## analyze-video

v1.4.0 で加わった Tool で，公開動画 1 本の指定した区間の映像と音声を Gemini に送り，質問への回答と根拠の場面を返します．
話している内容や動画の情報で答えられる質問には，先に `get-video-transcript` や `get-video-info` を使います．
これらは Gemini を使わないため，Gemini の費用がかからず，すぐに返ります．
スライドや画面の文字，人の動作など映像そのものや，話し声以外の音について知りたいときに `analyze-video` を使います．

使うには，サーバーの環境変数 `YOUTUBE_MCP_GEMINI_API_KEY` に自分の Gemini API キーを設定します．
キーがなくても一覧には表示され，呼び出すと `3401` を返します．
ほかの Tool はそのまま使えます．
解析の費用はキーを発行した Gemini のアカウントに請求され，時間切れや中止の後にも請求されることがあります．
使うモデルは `YOUTUBE_MCP_GEMINI_MODEL` で選べ，既定は `gemini-4-hydrogen` です．
[導入手順](../../../README.ja.md)

次は，動画の先頭から既定の設定で解析する入力です．

```json
{ "video": "abcdefghijk", "question": "急須にお湯を注ぐ場面はいつ？" }
```

| キー              | 型・既定値と動作                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| `video`           | 必須．動画 ID または [動画 URL](#動画を指定できる-url) の文字列．公開動画を指定する               |
| `question`        | 必須．映像や音声についての質問．空白以外の文字を含む                                              |
| `startSeconds`    | 0 以上の数値．解析を始める位置（動画の先頭からの秒数）．既定は 0                                  |
| `endSeconds`      | 正の数値．解析を終える位置．既定は動画の末尾．1 回の上限で手前に終わることがある                  |
| `fps`             | 0 より大きく 24 以下の数値．1 秒あたりに送るフレーム数．省略すると Gemini の既定の毎秒 1 フレーム |
| `mediaResolution` | `low`・`medium`・`high` のいずれか．各フレームの画質．省略すると Gemini の既定                    |

秒数には小数も指定できます．
Gemini 3・4 系のモデルでは，`low` と `medium` の 1 フレームあたりのトークン数は同じです．

次は出力の例です．

```json
{
  "videoId": "abcdefghijk",
  "answer": "0:42 ごろから急須にお湯を注いでいます．",
  "evidence": [
    { "startSeconds": 42, "endSeconds": 51, "description": "やかんから急須にお湯を注いでいる．" }
  ],
  "analyzedRange": { "startSeconds": 0, "endSeconds": 90 },
  "videoDurationSeconds": 90,
  "settings": { "fps": null, "mediaResolution": null, "model": "gemini-4-hydrogen" }
}
```

出力にはこの 6 キーが必ず入ります．
`answer` は Gemini の回答で，そのまま返します．
`evidence` は回答の根拠の場面の配列で，Gemini が示さなければ `[]` です．
場面の時刻には，`answer` の文中の時刻ではなく，`evidence` の `startSeconds`・`endSeconds`（元の動画の先頭からの秒数）を使います．
根拠の時刻は Gemini が示したとおりに返すため，`analyzedRange` の外になることもあります．
`analyzedRange` は Gemini に送った区間，`videoDurationSeconds` は YouTube が返した動画の長さ（秒）です．
`settings` は Gemini に送った設定とモデル名で，省略した `fps`・`mediaResolution` は `null` です．

### 1 回に解析できる長さと続き

1 回に解析できる長さは，送る映像と音声のトークン数の見積もりで決まり，`fps` と `mediaResolution` で変わります．

| 設定                                 | 1 回に解析できる長さ |
| ------------------------------------ | -------------------- |
| 既定（両方を省略），`low`，`medium`  | 900 秒               |
| `fps: 0.5`                           | 1,379 秒             |
| `fps: 2`                             | 530 秒               |
| `fps: 3`                             | 376 秒               |
| `mediaResolution: "high"`            | 311 秒               |
| `fps: 24`，`mediaResolution: "high"` | 14 秒                |

上限で切ると残りが 2 秒未満になる場合は，その残りも含めて解析します．
`analyzedRange.endSeconds` が `videoDurationSeconds` より小さければ，続きがあります．
続きは，同じ引数で `startSeconds` をその値にして呼び直します．
たとえば長さ 3,600 秒の動画を既定の設定で解析すると，1 回目の `analyzedRange` は 0〜900 秒です．
2 回目は次の引数で呼びます．

```json
{ "video": "lecture0123", "question": "構成図のスライドが映るのはいつ？", "startSeconds": 900 }
```

該当する場面が区間にない場合，Gemini はそのことを回答し，`evidence` を `[]` にすることがあります．
続けて呼ぶと，Gemini の 1 分あたりの上限に達して `3404` になることがあります．
その場合は，時間をおいて呼び直します．

### 失敗したとき

| 状況                                                   | 番号   | 対処                                              |
| ------------------------------------------------------ | ------ | ------------------------------------------------- |
| 開始位置が動画の長さ以上，または終了位置が開始位置以下 | `2011` | 文言に示された動画の長さの中で指定し直す          |
| 配信中・配信予定で，動画の長さが分からない             | `3411` | 配信の終了後に呼び直す                            |
| メンバー限定の動画など，Gemini が受け付けない動画      | `3405` | 公開動画を指定する                                |
| 区間が動画の最後の数秒から始まる                       | `3406` | 開始位置を早める                                  |
| Gemini の応答が 50 秒以内に返らない                    | `3407` | 範囲を狭めるか，`fps`・`mediaResolution` を下げる |

YouTube が返す動画の長さは，再生ページの表示より 1 秒長いことがあります．
その最後の 1 秒から始まる区間は Gemini が拒否するため，`3406` になります．
そのほかの番号と対処は [エラー番号と対処](./errors.md) を参照してください．

## 動画を指定できる URL

`get-video-info`・`list-video-subtitles`・`get-video-transcript`・`analyze-video` の `video` には，
ASCII 英数字・`_`・`-` からなる 11 文字の動画 ID または次の HTTP・HTTPS URL を指定できます．
`add-videos-to-playlist` の `videos` の各要素にも同じ形式を使います．
表の `ID` は動画 ID に置き換えます．

| ホスト                                             | パス                                                          |
| -------------------------------------------------- | ------------------------------------------------------------- |
| `youtube.com`・`www.youtube.com`・`m.youtube.com`  | `/watch?v=ID`，`/shorts/ID`，`/live/ID`，`/embed/ID`，`/v/ID` |
| `music.youtube.com`                                | `/watch?v=ID`                                                 |
| `youtu.be`・`www.youtu.be`                         | `/ID`                                                         |
| `youtube-nocookie.com`・`www.youtube-nocookie.com` | `/embed/ID`                                                   |

動画 URL に開始時刻や `list` があっても，対象はその動画 1 本です．

## list-comment-threads

動画 1 本またはチャンネル全体を対象に，動画へ直接付いた公開済みの親コメントを読みます．
親コメントと返信を読むには，選択中のチャンネルに `youtube.force-ssl` 権限が必要です．
`3201` が返ったら Google と連携し，`3236` なら同じチャンネルで再連携して必要な権限を付与します．
[Google との連携手順](./connections.md)

動画を指定する場合は `video` に動画の ID または対応する URL を渡します．
`order` の既定値は時系列順の `time` で，YouTube の関連度順に読むには `relevance` を指定します．
チャンネル全体を読む場合は，`video` の代わりに `channel` へチャンネル ID・チャンネル URL・`@handle` のいずれかを渡します．
チャンネル指定で使える順序は `time` です．
親・返信ともに，初回に指定できる `pageSize` は 1 ページに要求する件数の上限で，1〜100 件，既定は 20 件です．

```json
{ "video": "abcdefghijk", "order": "relevance", "pageSize": 20 }
```

結果には `threads` と `nextCursor` が入ります．
`threads` の各行には，対象動画の `videoId`，親コメントとその返信をまとめたスレッドの `threadId`，親コメント自身の `parentCommentId` が入ります．
`threadId` と `parentCommentId` は同じ値になることもありますが，返信を読むときは必ず `parentCommentId` を使います．
以前に取得した行に `threadId` がなければ，親コメント一覧を取得し直してください．
未知の項目を拒否するクライアントでは，親コメントの出力スキーマに `threadId` を必須の文字列として追加してください．

`totalReplyCount` は取得時の返信総数で，不明な場合は `null` が返ります．
親・返信ともに，`text` は改行を含むプレーンテキストの全文，`likeCount` は高評価数です．
`viewerRating` は選択チャンネルによる評価（`like`・`dislike`・未評価の `none`）で，取得できない値は `null` です．
件数の `0` は，0 件と分かっていることを表します．
`authorChannelId` と `videoChannelId` が両方とも得られ，一致すれば動画投稿チャンネル自身の発言です．
原文 `textOriginal`，添付画像の一時 URL `imageUrl`，投稿・更新日時 `publishedAt`・`updatedAt`，
著者の `authorDisplayName`・`authorChannelUrl` も両方の行に含まれます．
情報を取得できない項目もキーは残り，値は `null` です．

## list-comment-replies

親コメントの行にある `parentCommentId` を指定すると，その親に付いた公開済みの返信を読めます．
たとえば同じ行の `threadId` が `thread-2`，`parentCommentId` が `parent-1` なら，次の引数を渡します．

```json
{ "parentCommentId": "parent-1", "pageSize": 20 }
```

結果には `parentCommentId`，`replies`，`nextCursor` が入ります．
`replies` の各行の `commentId` は返信自身の ID で，行は YouTube から受け取った順に並びます．
選択したチャンネルに管理権限があっても，保留中の返信は公開結果から除かれます．

たとえば，次の返信ページには公開行が 0 件ですが，続きがあります．

```json
{ "parentCommentId": "parent-1", "replies": [], "nextCursor": "replies-page-2" }
```

続きは，返された `nextCursor` を同じ Tool に `cursor` だけで渡して取得します．
この場合，`list-comment-replies` を次の入力で再度呼びます．

```json
{ "cursor": "replies-page-2" }
```

親一覧のカーソルも別に保持します．
`list-comment-threads` が `threads-page-2` を返した場合は，その Tool に `{ "cursor": "threads-page-2" }` を渡します．
親・返信ともに `nextCursor: null` のときに終端です．
別の Tool または別の閲覧チャンネル用のカーソルは `2010`，取得中に選択チャンネルが変わると `3210` が返ります．
閲覧チャンネルを切り替えた場合は，初回の引数から読み直します．
コメントが無効な対象では `3013`，対象を取得できない場合は `3014` が返ります．
`3014` の場合は対象の ID と選択チャンネルの閲覧権限を確認します．

## get-channel-info

指定したチャンネルの公開情報を調べます．
たとえば [search-youtube](#search-youtube) のチャンネル候補の `id` か，動画の投稿元の `channelId` を `channels` に渡します．
Google 連携は不要です．
次の例では原文と翻訳のタイトルを取得し，説明文を省きます．

```json
{
  "channels": ["@walk"],
  "includeLocalizations": true,
  "descriptionMaxChars": 0
}
```

```json
{
  "results": [
    {
      "input": "@walk",
      "result": {
        "channelId": "UCabcdefghijklmnopqrstuv",
        "channelUrl": "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv",
        "title": "Walks",
        "publishedAt": "2012-01-01T00:00:00Z",
        "country": "JP",
        "defaultLanguage": "en",
        "localizations": {
          "ja": {
            "title": "散歩"
          }
        },
        "thumbnails": {},
        "bannerExternalUrl": null,
        "unsubscribedTrailer": "abcdefghijk",
        "topicCategories": [],
        "keywords": null,
        "statistics": {
          "subscriberCount": "1200",
          "hiddenSubscriberCount": false,
          "videoCount": "8",
          "viewCount": null
        },
        "relatedPlaylists": {
          "uploads": null
        },
        "status": {
          "privacyStatus": "public",
          "madeForKids": null
        }
      },
      "error": null
    }
  ]
}
```

`channels` は 1 件でも配列です．
チャンネル ID，`@handle`，対応する URL を合わせて 1〜50 件，異なるハンドルは 10 件まで指定できます．
URL は `https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv` や `https://www.youtube.com/@walk/videos` などです．
`results` は入力順で，重複も残ります．
取得できた入力には `result` と `error: null`，失敗した入力には `result: null` とエラー番号・説明を返します．

- `publishedAt` は開設日時，`unsubscribedTrailer` は未登録者向けの紹介動画 ID です．
  動画の詳細はこの ID で [get-video-info](#get-video-info) に問い合わせます．
- `statistics` の件数は数字の文字列です．
  `videoCount` は公開動画数で，非公開の登録者数や取得できない件数は `null` です．
- `includeLocalizations` を省くと原文だけを取得します．
  `true` の場合は原文を残し，言語コードごとの訳を `localizations` に追加します．
  訳がなければ空のオブジェクトになります．
- チャンネル詳細と登録先を調べる 4 本の Tool では，`descriptionMaxChars` の既定は説明文ごとに 500 文字です．
  原文，訳，登録した側，登録先にそれぞれ適用し，短縮した場合だけ `descriptionTruncated` が `true` になります．
  `-1` は全文，`0` は `description` と `descriptionTruncated` の両方を省きます．
  `0` 以外で説明文が不明なら，順に `null` と `false` です．

## get-my-channel-info

Google 連携で選択した自分のチャンネル 1 件を調べます．
[list-connected-channels](#list-connected-channels) の `activeChannelId` が対象です．
入力は `{}` で始められ，`includeLocalizations` と `descriptionMaxChars` は公開詳細と同じ指定です．

結果本体にはチャンネル詳細が直接入り，所有者限定の `ownerOnly` が加わります．
次は `ownerOnly` の値だけを抜粋した例です．

```json
{
  "longUploadsStatus": "allowed",
  "selfDeclaredMadeForKids": false,
  "likedVideosPlaylistId": "LL0123456789012345678901"
}
```

各項目は長い動画のアップロード可否，所有者が指定した子ども向け設定，高評価動画のリスト ID を表し，不明な値は `null` です．
同じ ID を公開詳細に渡しても `ownerOnly` は含まれません．

## list-my-subscriptions

使用中のチャンネルの登録先を 1 ページ取得します．
初回は `{}` でも呼び出せます．
`pageSize` は 1〜50 件（既定 50 件）で，`order` は `relevance`（関連度順，既定），
`alphabetical`（アルファベット順），`activity`（登録先のアクティビティ順）から選びます．

```json
{
  "order": "activity",
  "pageSize": 1,
  "descriptionMaxChars": 0
}
```

```json
{
  "activeChannelId": "UC0123456789012345678901",
  "subscriber": null,
  "subscriptions": [
    {
      "subscriptionId": "subscription-1",
      "channelId": "UCabcdefghijklmnopqrstuv",
      "channelUrl": "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv",
      "channelTitle": "Walks",
      "thumbnails": {},
      "subscribedAt": "2023-05-01T00:00:00Z",
      "totalItemCount": 12,
      "hasNewContent": true,
      "activityType": "uploads"
    }
  ],
  "pageInfo": {
    "totalResults": 2,
    "resultsPerPage": 1
  },
  "exceedsListingLimit": false,
  "nextCursor": "next-subscription-page"
}
```

`activeChannelId` は登録した側，`subscriber` はその表示情報です．
表示情報がなければ `subscriber` は `null` です．
各登録の `subscriptionId` は登録そのものを識別します．
登録先の詳細を調べるときは，`subscriptions` の要素の `channelId` を [get-channel-info](#get-channel-info) に渡します．
この例での登録日時（`subscribedAt`）は 2023 年，開設は 2012 年です．
コンテンツ件数の概算（`totalItemCount`）は 12 件，公開動画は 8 本です．

`hasNewContent` は新着ありなら `true`，なしなら `false`，不明なら `null` です．
`activityType` はすべての公開活動（`all`），アップロードのみ（`uploads`），不明（`null`）を表します．
`activity` の並び順から，未視聴の動画数や登録日時の前後は分かりません．

続きは `{"cursor":"next-subscription-page"}` のように，直前の `nextCursor` だけを `cursor` に渡します．
`nextCursor` が `null` ならその順で読める一覧は終わりです．
同じ順序では最大 1,000 件までで，`exceedsListingLimit` は報告総数（`pageInfo.totalResults`）が 1,000 件を超えたときに `true`，
上限以内なら `false`，総数不明なら `null` です．
一覧に見当たらない相手も，次の Tool で直接確認できます．

## check-my-subscriptions

使用中のチャンネルから指定した相手への登録状況を確認します．
`channels` の形式と件数上限は [get-channel-info](#get-channel-info) と同じで，一覧の取得やカーソルは不要です．

```json
{
  "channels": ["UCabcdefghijklmnopqrstuv", "@travel", "@unknown"],
  "descriptionMaxChars": 0
}
```

```json
{
  "activeChannelId": "UC0123456789012345678901",
  "subscriber": null,
  "results": [
    {
      "input": "UCabcdefghijklmnopqrstuv",
      "channelId": "UCabcdefghijklmnopqrstuv",
      "status": "subscribed",
      "subscription": {
        "subscriptionId": "subscription-1",
        "channelId": "UCabcdefghijklmnopqrstuv",
        "channelUrl": "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv",
        "channelTitle": "Walks",
        "thumbnails": {},
        "subscribedAt": "2023-05-01T00:00:00Z",
        "totalItemCount": 12,
        "hasNewContent": true,
        "activityType": "uploads"
      },
      "error": null
    },
    {
      "input": "@travel",
      "channelId": "UC0123456789012345678902",
      "status": "notSubscribed",
      "subscription": null,
      "error": null
    },
    {
      "input": "@unknown",
      "channelId": null,
      "status": "unknown",
      "subscription": null,
      "error": {
        "code": 3235,
        "message": "Channel not found. Check the channel ID, handle, or URL."
      }
    }
  ]
}
```

| `status`        | 判定と読み方                                                                     |
| --------------- | -------------------------------------------------------------------------------- |
| `subscribed`    | 登録済み．`subscription` に一覧と同じ形式の登録情報が入る                        |
| `notSubscribed` | 相手の存在を確認でき，指定照会が正常に完了しても該当する登録がなかった           |
| `unknown`       | 確認不能．`error` を確認する．相手の ID を特定できなければ `channelId` も `null` |

この例のように正常な照会で相手が見つからなかった場合，`isError` は `false` です．
通信失敗などで `isError` が `true` でも，一括取得の結果本体があれば，確認済みの入力は利用できます．
[エラーの読み方と再試行](./errors.md#チャンネル詳細と登録先) を参照してください．

## list-connected-channels

サーバーに連携したチャンネルと現在の投稿名義を調べます．
入力は空のオブジェクト `{}` です．
次の例では「Study」が使用中です．

```json
{
  "activeChannelId": "UC0123456789012345678901",
  "channels": [
    {
      "channelId": "UC0123456789012345678901",
      "channelTitle": "Study"
    }
  ]
}
```

`channels` は登録順の一覧です．
`channelTitle` は照会時の公開名で，取得できない場合は `null` です．
同名の場合も `channelId` で区別し，`activeChannelId` と一致する行を確認します．
未連携なら `channels` は空配列，`activeChannelId` は `null` です．
名前の照会に失敗すると，`isError: true` でも一覧と取得済みの名前に加えて `error` が返ることがあります．
保管庫を読み取れないときや照会中に登録が増えたときは，一覧を返しません．

### 書き込む前の確認

次の 4 本の Tool では，1 回の呼び出しで 1 件のコメントを操作します．
たとえば「この質問に返信して」と頼まれた場合は，次の順に確認します．

1. 投稿名義を確認します．
   変更する場合はサーバーを動かす端末の `auth use` で切り替え，[連携一覧](#list-connected-channels) を取り直します．
2. AI クライアントは，動画タイトル・動画の投稿元・使用する名義と，返信先の親コメントの本文・送信する返信の全文を利用者に示します．
   新規投稿では投稿する全文，編集では変更前後の全文，削除では削除する本文を示します．
   操作ごとに利用者の明示的な同意を得た場合だけ呼び出します．
3. 確認した `activeChannelId` を `expectedActiveChannelId` に指定します．
   サーバーは受付時と送信直前に名義を照合し，不一致なら送信しません．
   この入力でチャンネルは切り替わりません．

各入力例のキーはすべて必須で，`null` や余分なキーは使えません．
`video` は動画 ID または対応する URL，`text` は送信する全文です．
空文字列や空白だけの本文は使えません．
改行や前後の空白は保持されます．

## post-comment

動画に親コメントを投稿します．

```json
{
  "video": "abcdefghijk",
  "expectedActiveChannelId": "UC0123456789012345678901",
  "text": "この橋の名前は何ですか？"
}
```

作成に成功すると `status` は `posted` になり，スレッドの `threadId` と親自身の `commentId` が返ります．
親に宛先はないので `parentCommentId` は `null` です．

```json
{
  "status": "posted",
  "videoId": "abcdefghijk",
  "threadId": "thread-2",
  "commentType": "topLevel",
  "commentId": "parent-1",
  "parentCommentId": null,
  "authorChannelId": "UC0123456789012345678901",
  "moderationStatus": "published",
  "textMatches": true,
  "returnedText": null,
  "error": null
}
```

## reply-to-comment

[親一覧](#list-comment-threads) の同じ行から `videoId` を `video` に，`threadId` と `parentCommentId` を同名の引数に渡します．
上の投稿結果を使う場合は，親の `commentId` が返信先の `parentCommentId` です．
返信を直接の宛先にはできません．

```json
{
  "video": "abcdefghijk",
  "expectedActiveChannelId": "UC0123456789012345678901",
  "threadId": "thread-2",
  "parentCommentId": "parent-1",
  "text": "渡月橋です．"
}
```

次の結果では，返信の作成は成功し，公開は保留中です．
公開一覧にまだ出ていなくても，返信自身の `commentId` を編集・削除に使えます．

```json
{
  "status": "replied",
  "videoId": "abcdefghijk",
  "threadId": "thread-2",
  "commentType": "reply",
  "commentId": "reply-1",
  "parentCommentId": "parent-1",
  "authorChannelId": "UC0123456789012345678901",
  "moderationStatus": "heldForReview",
  "textMatches": true,
  "returnedText": null,
  "error": null
}
```

### 作成結果の読み方

- `moderationStatus` は `published`（公開），`heldForReview`（保留），`likelySpam`（スパムの可能性），`rejected`（公開拒否），`unknown`（不明）です．
  公開拒否と書き込み要求の失敗は区別します．
- `authorChannelId` は YouTube が作成結果に含めた投稿者 ID です．
  取得できない場合は `null` です．
- `textMatches` は原文が送信値と同じなら `true`，異なるなら `false`，原文を取得できなければ `null` です．
  `returnedText` は相違が確認できた場合だけ応答の原文で，それ以外は `null` です．
  本文が異なる場合や保留中でも，重複するため自動で投稿し直さないでください．

投稿直後の一覧に見当たらないときは，まず作成結果を確認してください．
`posted`・`replied` で `moderationStatus` が `published` でも，一覧への反映が遅れることがあります．
`heldForReview` なら投稿は受理されており，保留中は本人の投稿も公開一覧に表示されません．
一方，`failed` は送信した要求が拒否されたことを示します．
コメントを無効にした動画では，一覧取得が `3013`，投稿が `3009` となった例があります．
`3009` だけでは拒否の原因を特定できません．

## update-comment

自分の親コメントまたは返信の本文全体を置き換えます．
親なら `commentType` は `topLevel`，`commentId` は親自身の ID です．
返信なら `commentType` は `reply`，`commentId` は返信自身の ID です．
別端末での変更を上書きすることがあります．
画像または GIF のある投稿は編集できません．

```json
{
  "video": "abcdefghijk",
  "expectedActiveChannelId": "UC0123456789012345678901",
  "threadId": "thread-2",
  "commentType": "reply",
  "commentId": "reply-1",
  "text": "京都の渡月橋です．"
}
```

応答の対象と原文が一致した場合だけ `updated` になります．
原文が異なる場合は `unconfirmed` となり，対象を確認できたときだけ `returnedText` に異なる原文が入ります．

```json
{
  "status": "updated",
  "videoId": "abcdefghijk",
  "threadId": "thread-2",
  "commentType": "reply",
  "commentId": "reply-1",
  "parentCommentId": "parent-1",
  "authorChannelId": "UC0123456789012345678901",
  "moderationStatus": "heldForReview",
  "returnedText": null,
  "error": null
}
```

## delete-comment

編集と同じ方法で自分の投稿を指定し，本文を省きます．
動画の所有者でも他人の投稿は削除できません．
親を削除すると，他の人の返信も YouTube の画面と API の両方で見えなくなることがあります．
削除の同意を得る前に，返信への影響も説明してください．
サーバーは指定した ID だけを削除対象として送り，返信を個別に削除したり，削除後に再取得したりしません．
返信が見えなくなっても，返信自体が削除されたかどうかは分かりません．

返信を削除した直後は，返信一覧から消えても親の `totalReplyCount` に変更が反映されていないことがあります．
件数だけで失敗と判断して削除を繰り返さないでください．

```json
{
  "video": "abcdefghijk",
  "expectedActiveChannelId": "UC0123456789012345678901",
  "threadId": "thread-2",
  "commentType": "reply",
  "commentId": "reply-1"
}
```

削除に成功すると `deleted` が返り，公開状態と本文に関するキーはありません．

```json
{
  "status": "deleted",
  "videoId": "abcdefghijk",
  "threadId": "thread-2",
  "commentType": "reply",
  "commentId": "reply-1",
  "parentCommentId": "parent-1",
  "authorChannelId": "UC0123456789012345678901",
  "error": null
}
```

4 操作とも，送信前の中止は `notExecuted`，YouTube による要求の拒否は `failed`，反映の有無を確認できない場合は `unconfirmed` です．
`unconfirmed` や通信の中断後は再送せず，まず YouTube 上で対象を確かめてください．
[エラー番号と対処](./errors.md#コメントへの書き込み) を参照してください．

## list-my-playlists

Google 連携で選択中のチャンネルが所有する通常の再生リストを，非公開のものも含めて取得します．
初回は空のオブジェクトを渡せます．
返す件数を指定するときは `pageSize` を使います．

```json
{}
```

次の出力では，「勉強用」の `playlistId` を使って収録動画を取得できます．

```json
{
  "playlists": [{ "playlistId": "PL-123", "title": "勉強用", "itemCount": 2 }],
  "nextCursor": null
}
```

`playlists` は YouTube の応答順の配列です．
各要素の 3 キーは必須で，取得できない値は個別に `null` になります．
`playlistId` と `title` は文字列，`itemCount` はリスト全体の収録本数を表す非負の整数です．
本数が `0` なら空，`null` なら本数不明です．
所有するリストが 0 件なら `playlists` は `[]` です．
同名のリストは `playlistId` で識別します．
ID が `null` の行からは，次の Tool に渡すリストを指定できません．

## list-channel-playlists

指定したチャンネルの公開再生リストを，サーバーの API キーで取得します．
`channel` にチャンネル ID，`@ハンドル`，または YouTube チャンネルの URL を渡します．
`youtube.com/@handle` と `youtube.com/channel/ID` のトップページのほか，
末尾が `/playlists`，`/videos`，`/shorts`，`/streams` のタブ URL も使えます．
動画の投稿者を調べる場合は `get-video-info` が返す `result.channelId` を使います．
利用者が表示名だけを伝えた場合は，チャンネル URL を尋ねます．

```json
{ "channel": "@lectures", "pageSize": 1 }
```

次は公開リストが 1 件のときの出力例です．

```json
{
  "channelId": "UCabcdefghijklmnopqrstuv",
  "playlists": [{ "playlistId": "PL-study", "title": "Study", "itemCount": 3 }],
  "nextCursor": null
}
```

結果には対象の `channelId`，`playlists`，`nextCursor` が入ります．
公開リストの各行は `list-my-playlists` と同じ 3 項目です．
`playlistId` がある行を選び，その ID を `list-playlist-items` に渡すと収録動画を読めます．
途中のページが `playlists: []` でも，`nextCursor` があれば続きを取得します．
最後の `nextCursor` が `null` になるまですべてのページが空なら，このチャンネルの公開リストは 0 件です．
チャンネルを取得できない場合は `3235` などのエラーが返ります．

2026-12-04 の v1.2.0 開発版では，あるチャンネルの公開リストを 5 ページ目の末尾まで読めました．
限定公開と非公開のリストだけを持つチャンネルでは空の一覧が返り，1 件を公開にした後はそのリストの ID だけを取得できました．

## list-playlist-items

通常の再生リストから収録順に動画を取得します．
初回は API キーで読みます．
キーで読める公開リストや ID・URL が分かる限定公開リストは，Google 未連携でも，認可情報の保管庫が施錠されていても読めます．
YouTube が対象にアクセスできない，または対象が見つからないと返した場合だけ，選択中のチャンネルの Google 連携で同じページを 1 回試します．
この方法で，そのチャンネルが閲覧できる非公開リストも読めます．
API キーの無効，利用枠超過，通信障害では Google 連携に切り替えません．

2026-12-01 の v1.1.0 開発版では，公開リストと限定公開リストを API キーだけで読めました．
限定公開リストに追加した直後の動画は，Google 連携で先に表示され，後から API キーでも取得できました．
本人の非公開リストと，リストの存在が確認できない ID に対する API キーの応答は同じでした．
エラーだけから非公開か不存在かを判定することはできません．

初回の `playlist` は必須で，再生リスト ID または再生リストページの URL を文字列で指定します．

```json
{ "playlist": "https://www.youtube.com/playlist?list=PL-123", "pageSize": 1 }
```

次は先頭ページの出力例です．

```json
{
  "playlistId": "PL-123",
  "items": [
    {
      "playlistItemId": "item-A",
      "playlistPosition": 1,
      "videoId": "abcdefghijk",
      "title": "お茶のいれ方"
    }
  ],
  "nextCursor": "example-cursor"
}
```

例では全 2 件のうち先頭の 1 件を取得しています．
`playlistId` は全ページに入る文字列です．
`items` の各行が動画を収録した 1 回分に当たり，同じ動画を複数回収録すると収録順に別々の行が返ります．
各行には必ず 4 つのキーがあります．
`playlistItemId` は収録項目の ID，`videoId` は動画の ID，`title` は動画のタイトルで，いずれも文字列です．
`playlistPosition` はリスト全体で何番目かを 1 から数えた整数で，ページが変わっても通算します．
取得できない値は個別に `null` になり，欠損値を含む行も一覧に残ります．
閲覧できる空のリストは `items: []` で成功し，存在しないリストや閲覧できないリストでは Tool が失敗します．

リスト ID に使える文字は ASCII 英数字・`_`・`-` で，長さと接頭辞は固定しません．
URL は `https://www.youtube.com/playlist` に有効な `list` パラメーターが 1 個ある形式です．
ほかのクエリやフラグメントは無視します．
動画ページの `/watch?v=ID&list=…` は `playlist` として指定できません．

### 動画を指定してすべての収録分を探す

`playlist` と，探す動画の ID または URL を 1〜10 件並べた `match` を渡します．
検索では `pageSize` と `cursor` を省きます．
たとえば，あるリストに「お茶のいれ方」が何回，どの位置に入っているかを一度に調べられます．

```json
{ "playlist": "PL-study", "match": ["abcdefghijk"] }
```

```json
{
  "playlistId": "PL-study",
  "items": [
    {
      "playlistItemId": "item-A",
      "playlistPosition": 1,
      "videoId": "abcdefghijk",
      "title": "お茶のいれ方"
    },
    {
      "playlistItemId": "item-C",
      "playlistPosition": 3,
      "videoId": "abcdefghijk",
      "title": "お茶のいれ方"
    }
  ],
  "nextCursor": null,
  "inputErrors": []
}
```

結果はリストの収録順で，該当する各行に収録項目 ID，リスト全体での位置，動画 ID が入り，タイトルだけは `null` になり得ます．
有効な動画 ID でもリストに含まれていなければ，その動画の行はありません．
不正な動画指定は `inputErrors` に元の `input` と `error`（`code` と `message`）が入り，有効な動画の検索結果は返ります．
すべての指定が不正なら YouTube への照会を省き，`items` は空になります．
検索中の取得に失敗した場合は，途中の候補を返さずエラーになります．
検索でリストの内容は変わりません．
取り除きたい収録項目を選んだら，その ID を `remove-videos-from-playlist` に渡します．
移動したい収録項目の ID を [move-playlist-item](#move-playlist-item) に渡します．

## list-my-liked-videos

選択中のチャンネルの「高く評価した動画」を読みます．
初回は `{}` で既定のページを取得でき，件数を指定する場合は `pageSize` を渡します．

```json
{ "pageSize": 2 }
```

次の出力例は高評価動画 2 本を含むページです．

```json
{
  "playlistId": "LL-example",
  "items": [
    { "videoId": "abcdefghijk", "title": "お茶のいれ方" },
    { "videoId": "01234567890", "title": "お湯の温度" }
  ],
  "nextCursor": null
}
```

高評価動画の各行には `videoId` と `title` の 2 キーが入り，値はそれぞれ文字列または取得できなかった場合の `null` です．
一覧は収録順と重複を保ちます．
`nextCursor: null` は API で読める範囲の末尾を表します．
途中のページ取得に失敗するとエラーを返します．
YouTube がそのチャンネルの高評価リスト ID を提供しなかった場合は，エラー `3234` を返します．

2026-12-01 の開発版では，1 チャンネルで 13 本を 1 ページで取得し，動画 ID・タイトルの欠損はありませんでした．
同じチャンネルの YouTube 画面と件数・先頭・末尾が一致しました．
チャンネルによって件数や API から読める履歴の範囲は異なり得ます．

## 再生リストの次のページを読む

ページ単位で一覧を読むときは，4 本の Tool とも初回の `pageSize` は 1〜50 の整数で，省略時は 50 です．
返った件数が上限より少なくても，終了は `nextCursor` が `null` かどうかで判断します．
たとえば，`list-playlist-items` の続きは，同じ Tool に直前の値をそのまま渡します．

```json
{ "cursor": "example-cursor" }
```

続きには `cursor` だけを渡します．
最初のページで API キーを使った場合は，チャンネル切り替え後や保管庫の施錠後もキーで続きを読めます．
Google 連携で読み始めた場合は，最初と同じチャンネルを選択し，その認可を使える必要があります．
カーソルは発行した Tool にだけ渡せます．

次の出力例では 2 件目のタイトルを取得できましたが，動画 ID は不明です．
`nextCursor` が `null` なので，このリストの読み取りはここで終了します．

```json
{
  "playlistId": "PL-123",
  "items": [
    { "playlistItemId": "item-B", "playlistPosition": 2, "videoId": null, "title": "補足" }
  ],
  "nextCursor": null
}
```

ページ取得の途中でリストが編集されると，前のページとの重複や取りこぼしが起きることがあります．

## create-playlist

選択中のチャンネルに空のリストを作ります．
必須の `title` は空白以外の文字を 1 つ以上含む文字列です．
任意の `description` は文字列で，省略すると説明文を送りません．
`privacyStatus` は `private`（既定，非公開），`unlisted`（限定公開），`public`（公開）から選びます．
どの引数にも `null` は指定できません．
次の例では非公開リストを作成します．

```json
{ "title": "復習用" }
```

作成に成功すると，新しいリストを特定できる結果が返ります．

```json
{
  "status": "created",
  "playlistId": "PL-review",
  "playlistUrl": "https://www.youtube.com/playlist?list=PL-review",
  "error": null
}
```

4 キーは必須です．
`created` では `isError` は `false` で，返った ID または URL を `add-videos-to-playlist` に渡せます．
次の 3 状態では `isError` は `true`，ID と URL は `null` になり，`error` に整数の `code` と文字列の `message` が入ります．

| `status`      | 意味                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `notExecuted` | 書き込み権限の不足などのため，作成要求を送る前に停止しました．                                                           |
| `failed`      | YouTube が作成を拒否しました．理由を確認してタイトルなどの入力を見直します．                                             |
| `unconfirmed` | 要求の送信後，作成結果や新しい ID を確認できませんでした．再実行を判断する前に，そのチャンネルの再生リストを確認します． |

同じタイトルがあっても，作成に成功するたびに新しいリストができます．
作成直後は `list-my-playlists` に表示されるまで時間がかかる場合があります．
作成時に返った ID と URL を使えば，同名リストを区別できます．

## add-videos-to-playlist

`playlist` に追加先のリスト ID またはリストページの URL を 1 つ，`videos` に動画 ID・URL の文字列を 1〜10 件渡します．
追加先に使えるのは，選択中のチャンネルが作ったリスト，または `list-my-liked-videos` が返す本人の高評価リスト ID です．
高評価リストへの追加は，動画の評価を「高評価」に変えることがあります．
「後で見る」や別のチャンネルのリストは，閲覧できても追加先には指定できません．
通常のリストでタイトルだけが分かる場合は，先に `list-my-playlists` で目的の ID を特定します．

```json
{ "playlist": "PL-review", "videos": ["abcdefghijk", "01234567890"] }
```

処理と結果は入力順で，リスト内の表示順は YouTube 側の設定に従います．
同じ動画の重複や不正な動画文字列も 1 件ずつ数えます．
空配列，11 件以上，または文字列以外の要素がある場合は，追加を始める前に入力エラーになります．
追加先の形式が不正なら，項目一覧を含まないエラー `2007` を返します．
追加先の ID が有効な場合，構造化結果にはリストの ID・URL，入力と同じ件数・順序の `items`，停止理由 `stopReason` が入ります．
たとえば次の結果では，2 本目の送信前にチャンネルが切り替わりました．

```json
{
  "playlistId": "PL-review",
  "playlistUrl": "https://www.youtube.com/playlist?list=PL-review",
  "items": [
    { "input": "abcdefghijk", "status": "added", "playlistItemId": "item-A", "error": null },
    { "input": "01234567890", "status": "notExecuted", "playlistItemId": null, "error": null }
  ],
  "stopReason": {
    "code": 3210,
    "message": "Channel registrations changed. Wait for other changes to finish and retry the command."
  }
}
```

各項目の 4 キーは必須で，`input` は入力した元の文字列です．
表の公開エラーには `code` と `message` が入ります．

| 項目の `status` | `playlistItemId` | `error`    | 意味                                                                                              |
| --------------- | ---------------- | ---------- | ------------------------------------------------------------------------------------------------- |
| `added`         | 文字列           | `null`     | YouTube が追加を確認しました．ID は今回収録した 1 項目を区別します．                              |
| `failed`        | `null`           | 公開エラー | 動画の入力が不正，または YouTube が追加を拒否しました．その動画だけに関わる失敗なら次へ進みます． |
| `unconfirmed`   | `null`           | 公開エラー | 送信後の結果が不明です．残りを送る前に停止します．                                                |
| `notExecuted`   | `null`           | `null`     | この項目の追加要求は送っていません．理由は `stopReason` で確認できます．                          |

成功または動画単位の失敗だけで最後まで処理したときは，`stopReason` は `null`，`isError` は `false` です．
呼び出しが成功しても各項目の結果を確認してください．
追加先や認可の問題，チャンネルの切り替え，送信後の結果不明で停止した場合は，
`isError` は `true`，`stopReason` は公開エラーになり，それまでに追加できた項目はリストに残ります．

2026-12-01 の Windows での実測では，stdio と Streamable HTTP のどちらでも 10 本の追加に約 14 秒かかりました．
同じ実測で通常リストに同じ動画を 2 回指定すると，異なる `playlistItemId` の 2 項目として収録されました．
同じ入力を再送すると重複し得ます．
`unconfirmed`（`3304`）を受けたときや，キャンセル・切断で結果を受け取れなかったときは，
追加先の URL を開き，収録された動画を確認してから残りの追加を判断します．
中断した操作が作成なら，まず `list-my-playlists` と YouTube 画面で確かめます．
同名リストや同じ動画を見つけただけでは，どの要求で作成・追加されたかは確定できません．
サーバーが中断を受け取ると，それ以降の送信は止まります．
すでに送った操作は反映されることがあります．
サーバーによる書き込みの自動再送や，再接続後の残りの自動実行はありません．

## remove-videos-from-playlist

書き込み権限を持つチャンネルが作成した通常のリストから，選んだ収録分を外します．
元の動画，選ばなかった収録分，ほかのリストにある同じ動画は残ります．
最後の収録分を外しても，空になったリストは残ります．

1. `list-playlist-items` の `match` で動画を探します．該当する収録分が 1 件なら，その `playlistItemId` で特定できます．
2. 複数ある場合は，`playlistPosition` を示してどれを外すか利用者に確認します．
   上の例で「2 回目だけ」なら 3 番目の `item-C`，「この動画の収録分を全部」ならその動画の全収録項目 ID を選びます．
3. `playlist` にリストの ID または URL を，`playlistItemIds` に選んだ収録項目 ID を渡します．
   同じ ID を複数回指定した場合は，最初に指定された順に，その ID を 1 回だけ処理します．

```json
{ "playlist": "PL-study", "playlistItemIds": ["item-C"] }
```

```json
{
  "playlistId": "PL-study",
  "items": [{ "playlistItemId": "item-C", "status": "removed", "error": null }],
  "stopReason": null
}
```

| 項目の `status` | 意味                                                                                               |
| --------------- | -------------------------------------------------------------------------------------------------- |
| `removed`       | YouTube が指定した収録分の削除を確認しました．                                                     |
| `notFound`      | 所属を照会した時点でこのリストに収録項目がなかったため，削除要求を送りませんでした．               |
| `failed`        | YouTube が削除を拒否しました．所属の照会後に項目が消えていた場合（`3306`）は，次の項目に進みます． |
| `unconfirmed`   | 削除要求は送りましたが，結果を確認できませんでした（`3304`）．                                     |
| `notExecuted`   | この項目の削除要求を送る前に処理が止まりました．                                                   |

各行に `playlistItemId`，`status`，`error` が入り，`failed` と `unconfirmed` の場合だけ `error` に公開エラーが入ります．
`stopReason` は処理が最後まで進めば `null`，途中停止なら処理全体のエラーです．
停止や切断の後は同じ `match` で `list-playlist-items` を呼び，選んだ収録項目 ID のうち，どれが残ったかを確認します．
削除後は収録位置がずれることがあるため，ID で照合してから残りを外すか判断します．

## move-playlist-item

書き込み権限を付与したチャンネルが所有する手動順の再生リスト内の 1 件を移動します．
同じ動画が複数回入っていても，`playlistItemId` は収録分ごとに異なります．

1. `list-playlist-items` に `{ "playlist": "PL-study", "match": ["abcdefghijk"] }` を渡します．
   上の検索例では，同じ動画の収録分が 1 番目（`item-A`）と 3 番目（`item-C`）にあります．
2. 2 回目の収録分を先頭に移すには，`item-C` と移動先の `1` を指定します．
   `playlistPosition` はリスト全体で 1 から数え，末尾は現在の収録件数と同じ値です．

```json
{ "playlist": "PL-study", "playlistItemId": "item-C", "playlistPosition": 1 }
```

```json
{
  "playlistId": "PL-study",
  "playlistItemId": "item-C",
  "status": "moved",
  "playlistPosition": 1,
  "error": null
}
```

| `status`      | 意味と次の操作                                                                                                                                                                      |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `moved`       | YouTube が確認した位置が `playlistPosition` に入ります．現在と同じ位置を指定した場合も成功し得ます．                                                                                |
| `notExecuted` | 更新要求は未送信です．`3311` なら，収録項目がこのリストにあるか，移動先が範囲内かを確認します．                                                                                     |
| `failed`      | YouTube が移動を拒否しました．`3310` では，手動順への変更など `error.message` が示す対処を行います．                                                                                |
| `unconfirmed` | 更新要求は送信済みで，移動が反映された可能性があります（`3304`）．元と同じ `list-playlist-items` の検索で，同じ `playlistItemId` の現在位置を確かめてから再試行の要否を判断します． |

確定位置の `playlistPosition` が返るのは `moved` のときだけです．
ほかの 3 状態ではリストと収録項目の ID に加え，`error` に `code` と `message` が入ります．
移動中にクライアントがキャンセル・切断した場合も，接続を戻して同じ収録項目 ID を確認します．

## update-playlist

書き込み権限を持つチャンネルが作った通常のリストを編集します．
`playlist` にリストの ID または URL を渡し，`title`，`description`，`originalLanguage`，`privacyStatus` のうち 1 つ以上を指定します．
リストの元のタイトルと説明を「原文」と呼びます．
訳には，言語ごとにタイトルと説明があります．
たとえば次の入力は，原文のタイトルだけを変更します．

```json
{ "playlist": "PL-study", "title": "Summer lectures" }
```

原文を編集するときは `targetLanguage` を省略し，登録済みの日本語訳を編集するときは `"targetLanguage": "ja"` を指定します．
タイトルと説明はどちらか片方だけでも，両方を 1 回の呼び出しで指定しても構いません．
省略した項目の値を保ち，`description` に空文字を指定すると対象言語の説明を消去します．
`title` には空白以外の文字を 1 つ以上含めます．

| 変更したい内容                       | `playlist` と一緒に渡す引数                                                |
| ------------------------------------ | -------------------------------------------------------------------------- |
| 日本語訳の説明だけを変える           | `{"targetLanguage":"ja","description":"夏学期の資料"}`                     |
| 日本語訳のタイトルと説明を両方変える | `{"targetLanguage":"ja","title":"夏学期","description":"第1回からの講義"}` |
| 日本語訳の説明だけを消す             | `{"targetLanguage":"ja","description":""}`                                 |
| 原文の説明だけを消す                 | `{"description":""}`                                                       |
| リストを限定公開にする               | `{"privacyStatus":"unlisted"}`                                             |

言語には `en` や `ja` のような BCP 47 言語タグを使います．
原文の言語だけを設定・変更するには `{"playlist":"PL-study","originalLanguage":"en"}` のように指定します．
指定先の言語に訳がなければ，元のタイトルと説明を保ったまま原文の言語が変わります．
すでに訳があれば，その訳が新しい原文になり，旧原文は元の言語の訳として残ります．
同じ呼び出しで文言も編集する場合，`targetLanguage` は言語を切り替えた後の編集先を表します．
省略するか，新しい原文の言語を指定すると，新しい原文を編集します．

新しい訳を追加するときは，追加する言語と，その訳のタイトルを指定します．
訳の説明は省略できます．
原文の言語が未設定なら，`originalLanguage` も同じ呼び出しで指定します．
たとえば，英語の原文に初めて日本語訳を登録する場合は次の入力です．

```json
{ "playlist": "PL-study", "originalLanguage": "en", "targetLanguage": "ja", "title": "夏学期" }
```

日本語訳の登録後は，説明だけでも編集できます．
新しい訳に必要なタイトル，または訳を追加するために必要な原文の言語が不足すると，更新を送る前に `3309` が返ります．
`privacyStatus` はリスト全体の公開範囲で，`private`，`unlisted`，`public` から選びます．

成功時は `{"playlistId":"PL-study","status":"updated","error":null}` が返ります．
有効なリスト ID への更新が成功しなかったときは，`error.code` と `error.message` を確認します．
`notExecuted` は更新送信前の停止，`failed` は YouTube による拒否，`unconfirmed`（`3304`）は送信後の結果が不明であることを表します．
YouTube が更新の競合を返した場合（`3308`）や結果が不明な場合は，YouTube でそのリストを開き，現在の設定を確かめてから次の編集を判断します．

## delete-playlist

書き込み権限を持つチャンネルが作った通常のリスト全体を削除します．
同名のリストがある場合は `list-my-playlists` で目的の ID を特定し，`playlist` にその ID または URL を渡します．

```json
{ "playlist": "PL-study" }
```

YouTube が削除を確認すると `{"playlistId":"PL-study","status":"deleted","error":null}` が返ります．
元の動画やほかのリストでの収録分は残ります．
リストを残して一部の収録分を外す場合は `remove-videos-from-playlist` を使います．

有効なリスト ID に対するほかの状態は，`update-playlist` と同じ `notExecuted`，`failed`，`unconfirmed` で，`error` に公開エラーが入ります．
`unconfirmed` や切断の後は，`list-my-playlists` を末尾まで読んで対象 ID の有無を調べ，YouTube 上でも確認してから再実行を判断します．

2026-12-04 の Windows での v1.2.0 開発版の実測では，同名リスト 2 件のうち一方を削除すると，YouTube が HTTP `204` を返しました．
別の読み取りで，選択した ID のリストが消え，もう一方のリストとその収録分が残ったことを確認しました．
