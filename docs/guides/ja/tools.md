# YouTube MCP Server の Tool リファレンス

[English](../tools.md)

v1.0.0 の 4 本の読み取り Tool を対象に，引数の渡し方と結果の読み方を示します．
サーバーの起動には YouTube Data API の API キー（`YOUTUBE_API_KEY`）が必要です．
再生リストを読むときは，利用する YouTube チャンネルを Google の読み取り専用認可（OAuth）で連携します．
連携前も 4 本すべてが Tool 一覧に表示されます．
導入手順は [README](../../../README.ja.md) を参照してください．

| 調べたいこと                         | Tool                   | Google 連携 |
| ------------------------------------ | ---------------------- | ----------- |
| 公開動画のタイトル・説明・長さなど   | `get-video-info`       | 不要        |
| 公開動画の既存字幕と発言時刻         | `get-video-transcript` | 不要        |
| 自分のチャンネルが所有する再生リスト | `list-my-playlists`    | 必要        |
| 選んだ再生リストの収録順と動画 ID    | `list-playlist-items`  | 必要        |

たとえば「自分の『勉強用』リストから，お茶のいれ方を説明した動画とその発言時刻を教えて」という依頼には，次の順で使えます．

1. `list-my-playlists` で「勉強用」を見つけ，その `playlistId` を取得します．
2. その ID を `list-playlist-items` に渡し，収録動画の `videoId` を取得します．
3. 取得した ID で `get-video-info` を呼び，タイトルや説明から動画を選びます．
4. 選んだ動画に字幕があれば，`get-video-transcript` で発言と時刻を確認します．

## 入出力例の読み方

以下の入力例は，各 Tool に渡す引数オブジェクトです．
出力例には成功時のデータを載せています．
ID・動画情報・字幕・カーソルの値は説明用です．
stdio と Streamable HTTP のどちらの接続でも，同じ引数を使えます．

成功時は `isError: false` で，`structuredContent` に結果が入り，`content[0].text` にも結果の JSON 文字列が入ります．
`get-video-info` では，後述のとおり `structuredContent` の外側の形がプロトコル版によって変わります．
サーバーが Tool 実行全体の失敗を返すときは `isError: true` で，`content[0].text` に説明と `[番号]` が入ります．
入力スキーマに合わず MCP SDK が拒否した要求には，サーバー独自のエラー番号は付きません．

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

## get-video-transcript

ログインせずに視聴できる公開動画 1 本から，既存の字幕を動画の先頭からの秒数とともに取得します．
初回は文字列の `video` だけを渡します．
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
投稿者字幕（`manual`）を優先し，対象となる投稿者字幕がなければ元の自動生成字幕（`automatic`）を選びます．
同じ種類に複数言語があれば，既定音声言語との完全一致，基本言語の一致を順に優先します．
ライブチャットと自動翻訳字幕は対象外です．
言語・時間範囲・ページサイズを指定する引数はありません．
選んだ字幕に取得可能な WebVTT（時刻付き字幕形式）がなければ，Tool は失敗します．

`segments` は字幕順の配列です．
正常な区間の `startSeconds`・`endSeconds` は数値，`text` は文字列です．
区間に異常がある場合も読めた値を残し，読めない値を `null`，理由をその区間の `error.message` に入れます．
ページの上限は JSON にしたページ全体で 50,000 書記素です．
長い本文を分割したときは，最後を含む各断片に元の時刻と `partial: true` が付きます．

`nextCursor` が文字列なら，同じ Tool に次の形で続きを要求します．
実際には `example-cursor` を直前に返った値に置き換えます．
`nextCursor` が `null` なら取得完了です．

```json
{ "cursor": "example-cursor" }
```

カーソルは，同じサーバープロセスが保持する字幕の続きを指します．
保存または最後の正常利用から 30 分経過した場合，サーバーの再起動時，保持上限（100 件・合計 64 MiB）による退避時には使えなくなります．
保存済み字幕を参照できないエラー `3117` を受けたら，元の `video` で先頭から取得し直します．

## 動画を指定できる URL

`get-video-info` と `get-video-transcript` の `video` には，ASCII 英数字・`_`・`-` からなる 11 文字の動画 ID，
または次の HTTP・HTTPS URL を指定できます．
表の `ID` は動画 ID に置き換えます．

| ホスト                                             | パス                                                          |
| -------------------------------------------------- | ------------------------------------------------------------- |
| `youtube.com`・`www.youtube.com`・`m.youtube.com`  | `/watch?v=ID`，`/shorts/ID`，`/live/ID`，`/embed/ID`，`/v/ID` |
| `music.youtube.com`                                | `/watch?v=ID`                                                 |
| `youtu.be`・`www.youtu.be`                         | `/ID`                                                         |
| `youtube-nocookie.com`・`www.youtube-nocookie.com` | `/embed/ID`                                                   |

動画 URL に開始時刻や `list` があっても，対象はその動画 1 本です．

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

## list-playlist-items

選択中のチャンネルで閲覧できる通常の再生リストから，収録順に動画を取得します．
自分のリストのほか，他の人が共有した公開・限定公開のリストも対象です．
初回の `playlist` は必須で，再生リスト ID または再生リストページの URL を文字列で指定します．

```json
{ "playlist": "https://www.youtube.com/playlist?list=PL-123", "pageSize": 1 }
```

次は先頭ページの出力例です．

```json
{
  "playlistId": "PL-123",
  "items": [{ "videoId": "abcdefghijk", "title": "お茶のいれ方" }],
  "nextCursor": "example-cursor"
}
```

例では全 2 件のうち先頭の 1 件を取得しています．
`playlistId` は全ページに入る文字列です．
`items` は収録順と同じ動画の重複を保ちます．
各要素は `videoId` と `title` の両方のキーを持ちます．
それぞれ文字列または `null` で，両方が `null` の行も残ります．
閲覧できる空のリストは `items: []` で成功し，存在しないリストや閲覧できないリストでは Tool が失敗します．

リスト ID に使える文字は ASCII 英数字・`_`・`-` で，長さと接頭辞は固定しません．
URL は `https://www.youtube.com/playlist` に有効な `list` パラメーターが 1 個ある形式です．
ほかのクエリやフラグメントは無視します．
動画ページの `/watch?v=ID&list=…` は `playlist` として指定できません．

### 再生リストの次のページを読む

一覧の 2 本とも，初回の `pageSize` は 1〜50 の整数で，省略時は 50 です．
返った件数が上限より少なくても，終了は `nextCursor` が `null` かどうかで判断します．
前の出力例の続きは，同じチャンネルを選択したまま，同じ `list-playlist-items` に次の形で要求します．
`example-cursor` は例示用です．
実際には直前に返った文字列をそのまま使います．

```json
{ "cursor": "example-cursor" }
```

続きには `playlist` や `pageSize` を付けません．
別の Tool や別のチャンネルのカーソルは使えません．
次の出力例では 2 件目のタイトルを取得できましたが，動画 ID は不明です．
`nextCursor` が `null` なので，このリストの読み取りはここで終了します．

```json
{
  "playlistId": "PL-123",
  "items": [{ "videoId": null, "title": "補足" }],
  "nextCursor": null
}
```

ページ取得の途中でリストが編集されると，前のページとの重複や取りこぼしが起きることがあります．
