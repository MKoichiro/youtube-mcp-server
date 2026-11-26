# youtube-mcp-server

公開 YouTube 動画の基本情報や時刻付き字幕を，MCP クライアントから取得する TypeScript 製の MCP サーバーです．
npm 配布版 `0.3.0` は，動画情報の [get-video-info](#get-video-info) と，既存字幕の [get-video-transcript](#get-video-transcript) を提供します．
どちらも stdio（標準入出力）と Streamable HTTP に対応し，引数を省略すると stdio で起動します．
導入手順は [npm 配布版の登録](#npm-配布版を-npx-で登録する場合)を参照してください．
リポジトリからビルドすると，どちらの接続方式でも，再生リストを読む 2 本を加えた計 4 本の Tool を利用できます．
再生リストを読むときは，[端末で Google と連携](#端末での-google-連携リポジトリ版)してください．

## 現在の機能

### get-video-info

MCP の初期化応答に示すサーバー名は `@bird-at-nemo/youtube-mcp-server`，バージョンは `0.3.0` です．
`get-video-info` は YouTube Data API v3 の公式 SDK `@googleapis/youtube` で公開動画の情報を取得し，`readOnlyHint: true` を公開します．
`get-video-info` の `0.1.0` の入力形式については，[旧版からの移行](#010-からの移行)を参照してください．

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

各要素の `localOptions` と，全動画に共通の `globalOptions` で，返す内容を変更できます．
どちらも省略でき，項目ごとに `localOptions`，`globalOptions`，既定値の順に適用します．

| フィールド            | 指定できる場所                  | 型                | 既定値         | 内容                                          |
| --------------------- | ------------------------------- | ----------------- | -------------- | --------------------------------------------- |
| `descriptionMaxChars` | `localOptions`・`globalOptions` | `-1` 以上の整数   | `500`          | 説明文の文字数の上限．`0` は省略，`-1` は全文 |
| `tags`                | `localOptions`・`globalOptions` | 真偽値            | `false`        | タグを返す場合は `true`                       |
| `language`            | `globalOptions`                 | BCP 47 の言語タグ | 動画の既定言語 | タイトルと説明文の希望言語                    |

次の例では，1 件目は説明文の全文とタグを返し，2 件目は説明文を 200 文字までに抑えます．
どちらも，日本語の翻訳が登録されていれば翻訳を返します．

```json
{
  "videos": [
    {
      "video": "dQw4w9WgXcQ",
      "localOptions": { "descriptionMaxChars": -1, "tags": true }
    },
    { "video": "https://youtu.be/abcdefghijk" }
  ],
  "globalOptions": { "descriptionMaxChars": 200, "language": "ja" }
}
```

文字数は，見た目の 1 文字に近い単位（書記素クラスタ）で数えます．
空白と改行も数え，短縮しても末尾に省略記号は付けません．
短縮した場合は `descriptionTruncated` が `true` になります．
続きが必要な場合は，その動画を `descriptionMaxChars: -1` で取得し直します．
これは新しい API 呼び出しになります．

`language` には `ja`，`en-GB`，`zh-TW` のような言語タグを指定します．
`en_US` のようにアンダースコアを使う形式は受け付けません．
形式が正しくても，YouTube が対応しているとは限りません．
翻訳が登録されていない動画は既定言語の文章を返し，サーバーによる自動翻訳は行いません．
返した文章の言語を示すフィールドはないので，翻訳が使われたかどうかは応答から判別できません．
YouTube が言語コードを拒否した場合は，要求全体がエラー番号 `3012` で失敗します．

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

要素の `result` が持つ動画情報は，次の表で任意とした 3 キーを除き，すべてのキーを必ず持ちます．
必須のキーは，`undefined` やキーの欠落ではなく，項目に応じて `null` または `[]` を使います．

| フィールド             | 型                  | 内容                                                                                                                                      |
| ---------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `videoId`              | 文字列              | 要求した動画の 11 文字の ID                                                                                                               |
| `title`                | 文字列または `null` | タイトル．取得できなければ `null`                                                                                                         |
| `channelId`            | 文字列または `null` | チャンネル ID．取得できなければ `null`                                                                                                    |
| `channelTitle`         | 文字列または `null` | チャンネル名．取得できなければ `null`                                                                                                     |
| `publishedAt`          | 文字列または `null` | UTC の ISO 8601 日時．取得できなければ `null`                                                                                             |
| `durationSeconds`      | 整数または `null`   | 総秒数．非負の安全な整数．未取得の場合と，配信中・配信予定で長さが未確定の場合は `null`                                                   |
| `thumbnails`           | 配列                | サムネイル候補．候補がなければ `[]`                                                                                                       |
| `normalizedVideoUrl`   | 文字列              | 動画 ID から生成した標準形式の YouTube 動画 URL                                                                                           |
| `statistics`           | オブジェクト        | 再生数 `viewCount`・高評価数 `likeCount`・コメント数 `commentCount` の 3 キーを必ず持つ．各値は 10 進数字の文字列または `null`            |
| `hasManualCaptions`    | 真偽値または `null` | 自動生成以外の字幕があれば `true`．取得できなければ `null`                                                                                |
| `defaultLanguage`      | 文字列または `null` | タイトルと説明文の既定言語．返した文章の言語ではない．取得できなければ `null`                                                             |
| `defaultAudioLanguage` | 文字列または `null` | 既定の音声言語．取得できなければ `null`                                                                                                   |
| `liveStatus`           | 文字列または `null` | 配信の状態．`none`・`upcoming`・`live` のいずれか．取得できなければ `null`                                                                |
| `liveStreamingDetails` | オブジェクト        | 開始予定 `scheduledStartTime`・開始 `actualStartTime`・終了 `actualEndTime` の 3 キーを必ず持つ．各値は UTC の ISO 8601 日時または `null` |
| `retrievedAt`          | 文字列              | API の応答を取得した UTC の ISO 8601 日時．動画の更新日時ではない                                                                         |
| `description`          | 文字列または `null` | 任意．説明文．取得できなければ `null`．`descriptionMaxChars` が `0` ならキーを省略                                                        |
| `descriptionTruncated` | 真偽値              | 任意．サーバーが説明文を短縮した場合だけ `true`                                                                                           |
| `tags`                 | 文字列の配列        | 任意．`tags` が `true` の入力だけキーを持つ．タグがなければ `[]`                                                                          |

`description` と `descriptionTruncated` は，両方を返すか両方を省略します．
`description` が `null` なら，`descriptionTruncated` は `false` です．

`thumbnails` の各要素は，空でない文字列の `url`，整数または `null` の `width`・`height` をすべて含みます．
幅と高さはピクセル単位の非負の安全な整数です．
`url` の構文や到達可能性は検証しません．

`statistics` の各値は，数値ではなく 10 進数字の文字列で返します．
JavaScript の数値では正確に表せない大きな値も，丸めずに返すためです．
YouTube が値を返さない場合は `null` で，`"0"` とは区別します．
たとえば，コメントが無効な動画の `commentCount` は `null` になります．

`hasManualCaptions` は，YouTube API の `contentDetails.caption` に基づく，自動生成以外の字幕の有無です．
自動生成字幕しかない動画は `false` になるので，`false` でも字幕がまったくないとは限りません．

`liveStatus` の `none` は，配信ではない動画と，配信が終わった動画の両方を表します．
配信が終わった動画は，`liveStreamingDetails.actualEndTime` に終了日時を持ちます．
YouTube が配信の情報を返さない動画（通常の動画など）では，`liveStreamingDetails` の 3 つの値がすべて `null` です．
配信中・配信予定の動画で長さが決まっていない場合，`durationSeconds` は `null` です．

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
        "publishedAt": null,
        "durationSeconds": null,
        "thumbnails": [],
        "normalizedVideoUrl": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "statistics": {
          "viewCount": "12345",
          "likeCount": "678",
          "commentCount": null
        },
        "hasManualCaptions": false,
        "defaultLanguage": "en",
        "defaultAudioLanguage": "en",
        "liveStatus": "none",
        "liveStreamingDetails": {
          "scheduledStartTime": null,
          "actualStartTime": null,
          "actualEndTime": null
        },
        "description": null,
        "descriptionTruncated": false,
        "retrievedAt": "2026-10-30T00:00:00.000Z"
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
      "text": "[{\"input\":\"dQw4w9WgXcQ\",\"result\":{\"videoId\":\"dQw4w9WgXcQ\",\"title\":\"Example title\",\"channelId\":null,\"channelTitle\":null,\"publishedAt\":null,\"durationSeconds\":null,\"thumbnails\":[],\"normalizedVideoUrl\":\"https://www.youtube.com/watch?v=dQw4w9WgXcQ\",\"statistics\":{\"viewCount\":\"12345\",\"likeCount\":\"678\",\"commentCount\":null},\"hasManualCaptions\":false,\"defaultLanguage\":\"en\",\"defaultAudioLanguage\":\"en\",\"liveStatus\":\"none\",\"liveStreamingDetails\":{\"scheduledStartTime\":null,\"actualStartTime\":null,\"actualEndTime\":null},\"description\":null,\"descriptionTruncated\":false,\"retrievedAt\":\"2026-10-30T00:00:00.000Z\"},\"error\":null},{\"input\":\"https://youtu.be/bbbbbbbbbbb\",\"result\":null,\"error\":null},{\"input\":\"not-a-video\",\"result\":null,\"error\":{\"code\":2001,\"message\":\"Expected a YouTube video URL or an 11-character video ID.\"}}]"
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
サムネイルは取得できた候補をすべて返します．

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

### `0.1.0` からの移行

`get-video-info` の `0.1.0` と `0.2.0` では，入出力が次のように異なります．

| 項目                       | `0.1.0`                            | `0.2.0`                                                                                                                       |
| -------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 入力                       | `{ "video": "..." }`               | `{ "videos": [{ "video": "..." }] }`．1 件でも配列で指定                                                                      |
| 動画情報の位置             | `structuredContent` そのもの       | 配列の各要素の `result`                                                                                                       |
| URL／ID の形式不正         | 要求全体が `isError: true`         | 該当する要素の `error`．他の入力の結果は返す                                                                                  |
| 動画を取得できない場合     | 要求全体がエラー番号 `3005` で失敗 | 該当する要素の `result` と `error` が `null`                                                                                  |
| 説明文                     | 全文                               | 既定で先頭 500 文字．全文は `globalOptions.descriptionMaxChars: -1`                                                           |
| タグ                       | なし                               | `tags: true` の入力だけ返す                                                                                                   |
| 取得日時                   | なし                               | `retrievedAt` を常に返す                                                                                                      |
| 統計・字幕・言語・配信     | なし                               | `statistics`・`hasManualCaptions`・`defaultLanguage`・`defaultAudioLanguage`・`liveStatus`・`liveStreamingDetails` を常に返す |
| 配信中・配信予定の動画時間 | `0`                                | 長さが決まっていなければ `durationSeconds` は `null`                                                                          |

`get-video-info` に旧形式の `{ "video": "..." }` を渡すと，入力検証エラーになります．
`3005` は発行を終了しました．
別の意味では再利用せず，動画を取得できない場合に新しい番号も割り当てません．

### get-video-transcript

ログインせずに視聴できる公開動画 1 本から，既存の字幕を時刻付きで取得します．
通常の動画，Shorts，処理が完了した配信アーカイブが対象です．
この Tool は `readOnlyHint: true` を公開します．

最初の要求は `video` に 11 文字の動画 ID または URL を指定します．
利用できる URL は[対応範囲](#対応範囲)を参照してください．
次は入力例です．実行時は字幕のある動画に置き換えてください．

```json
{ "video": "abcdefghijk" }
```

成功すると，`structuredContent` に次の形の字幕 1 ページが返ります．
これは説明用の字幕です．0.5 秒から 2 秒までが 1 区間で，`nextCursor` が `null` なので，このページで完了です．

```json
{
  "videoId": "abcdefghijk",
  "language": "ja",
  "subtitleType": "manual",
  "segments": [{ "startSeconds": 0.5, "endSeconds": 2, "text": "湯を沸かします．" }],
  "nextCursor": null
}
```

`nextCursor` が文字列なら，同じ Tool に次の形で続きを要求します．
例の文字列を，直前のページで受け取った値にそのまま置き換えてください．

```json
{ "cursor": "直前の nextCursor の値" }
```

入力は文字列の `video` または `cursor` のどちらか一つです．
希望言語や時間範囲を指定するオプションはありません．
投稿者提供の字幕（`manual`）を優先し，対象となる投稿者字幕がない場合は自動生成字幕（`automatic`）を選びます．
同じ種類に複数の言語がある場合は，動画の既定音声言語との完全一致，基本言語の一致の順に優先します．
YouTube の自動翻訳とライブチャットは除外します．
選んだ字幕に取得可能な WebVTT（時刻付き字幕のファイル形式）がない場合は `3110` を返します．
音声からの文字起こしや翻訳は行いません．

各ページには例の 5 キーが必ず入り，`content` のテキスト 1 件にも同じページが JSON 文字列で入ります．
`videoId` は動画 ID，`language` は選ばれた字幕の言語（不明なら `null`），`subtitleType` は字幕の提供元です．
`segments` は字幕順の配列で，`startSeconds` と `endSeconds` は動画先頭からの秒数，`text` はその区間の本文です．
一部を読めない区間でも読めた値を残し，読めない項目を `null` にします．
その区間の `error.message` に理由が入り，時刻が逆転している場合は，両方の時刻と理由を返します．

1 ページの上限は，キー・時刻・カーソルを含むページ全体を JSON にしたときの 50,000 書記素（見た目の 1 文字に近い単位）です．
長い区間の本文を分割した場合は，最後を含む全断片に元の時刻と `partial: true` が付きます．
`partial` は分割したときだけ，`error` は区間に異常があったときだけ含まれます．

`cursor` は同じサーバープロセスがメモリーに保持した字幕を読みます．
有効な間は同じ値で同じページを取得できます．
最後に保存または正常に利用してから 30 分で失効し，再起動や保持上限（100 件・合計 64 MiB）でも失効します．
`3117` が返ったら `video` で先頭から取得し直してください．

### 対応範囲

`get-video-info` と `get-video-transcript` は，動画 ID 単独，または次の表に示すホストとパスの組合せを受け付けます．
`ID` は ASCII 英数字・`_`・`-` からなる 11 文字です．
URL のプロトコルは HTTP または HTTPS を指定してください．

| ホスト                                             | 対応するパス                                                           |
| -------------------------------------------------- | ---------------------------------------------------------------------- |
| `youtube.com`・`www.youtube.com`・`m.youtube.com`  | `/watch?v=ID`，`/shorts/ID`，`/live/ID`，`/embed/ID`，旧形式の `/v/ID` |
| `music.youtube.com`                                | `/watch?v=ID`                                                          |
| `youtu.be`・`www.youtu.be`                         | `/ID`                                                                  |
| `youtube-nocookie.com`・`www.youtube-nocookie.com` | `/embed/ID`                                                            |

対応する URL はどれも同じ規則で動画 ID に変換します．
`watch?v=ID&list=...` は `v` の動画 1 件を対象とし，時刻・再生リストなどの追加情報は取得条件にしません．
動画情報の取得可否は YouTube API の応答，字幕の取得可否は動画の配信状態と利用できる字幕によって決まります．

- 表にないホストやパス，動画 ID の後ろに余分なパスを付けた URL は受け付けません．
- `/embed/videoseries`・`/embed/live_stream` は単一動画を指定しないため，受け付けません．
- `/embed/watch?v=ID`・`/live/watch?v=ID`・`/shorts/watch?v=ID` のような混合形式は受け付けません．
- チャンネル・プレイリスト・クリップの URL，`attribution_link`・`redirect` のような別 URL を内包する形式は対象外です．
- 動画検索，動画内容の要約・映像解析は未実装です．
- サムネイルの返却量制御は，初版以降の対応予定です．

### 再生リストを読む（リポジトリ版）

1. `list-my-playlists` に `{}` を渡すと，選択中のチャンネルが所有する再生リストを，非公開のものも含めて取得できます．
   成功応答の `structuredContent.playlists` の各項目には，`playlistId`，名前 `title`，収録本数 `itemCount` が入ります．
   取得できない値は `null` で，収録本数が `0` のリストは空です．
2. `list-playlist-items` の `playlist` に，選んだ項目の `playlistId` を渡します．
   選択中のチャンネルで閲覧できる他の人の公開・限定公開リストも，ID または再生リストページの URL で指定できます．
   例えば `{"playlist":"PL-123","pageSize":1}` の `PL-123` を実際の ID に置き換えると，最大 1 件ずつ取得できます．
   成功応答の `structuredContent` には対象の `playlistId` と収録順の `items` が入り，同じ動画の重複も保ちます．
   各項目には `videoId` と `title` が入り，それぞれ取得できない値は `null` になります．
3. 公開動画の `videoId` が得られたら，`get-video-info` の `videos` 配列の各要素の `video` に渡して説明文を取得できます．
   字幕のある動画は，`get-video-transcript` の `video` に 1 本ずつ渡すと，発言と時刻を確認できます．

どちらの一覧も，初回の `pageSize` は 1〜50 の整数で，省略時は 50 件です．
`structuredContent.nextCursor` が文字列なら，同じチャンネルのまま，同じ Tool に `{"cursor":"直前の nextCursor の値"}` だけを渡します．
`nextCursor` が `null` なら最終ページです．
空の一覧は成功応答で，`playlists` または `items` が `[]` になります．
閲覧できないリストを指定した場合はエラーになります．

## 環境

- Ubuntu on WSL2 / Bash
- Node.js 24 系，または 26 以降（リポジトリでの開発時の固定版は `mise.toml`）
- npm（Node.js に同梱）

字幕を要求すると，サーバーが字幕取得用の `yt-dlp`（固定版 `2026.10.26`）を準備します．
サーバーの実行ユーザーには，キャッシュへの書き込みと，保存したファイルを実行できる権限が必要です．
保存済みの実行ファイルは SHA-256 が一致すれば再利用し，未保存または不一致なら GitHub Releases から取得して照合します．
WSL2 では，絶対パスの `XDG_CACHE_HOME` があればその下に，それ以外は `~/.cache` の下に保存します．
新しい `video` 要求はこの実行ファイルを使って YouTube から字幕を取得し，`cursor` 要求は保存済みの字幕を読みます．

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

サーバーの起動には `YOUTUBE_API_KEY` が必要です．
Google Cloud のプロジェクトで YouTube Data API v3 を有効化し，API キーを作成してください．
字幕取得でも，候補に複数の既知の言語があり，動画の既定音声言語を調べるときにこの API を使用します．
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

## 端末での Google 連携（リポジトリ版）

リポジトリ版の認証 CLI では，Google に YouTube の読み取りを許可し，この環境に登録するチャンネルを管理できます．
操作は MCP サーバーとは別に端末で実行でき，`YOUTUBE_API_KEY` は不要です．
サーバーの起動には引き続き API キーが必要で，`get-video-info` と `get-video-transcript` は Google 未連携でも使えます．
再生リストの 2 本も未連携の状態から一覧に表示されます．
呼び出すと連携方法が案内されるので，端末で連携してから，同じ MCP 接続で再試行してください．

### 初回のチャンネル登録

1. 自分の Google Cloud プロジェクトで YouTube Data API v3 を有効にし，デスクトップアプリ用の OAuth クライアントを作成します．
   設定 JSON をダウンロードし，自分だけが読める場所に保存します．
   [Google のデスクトップアプリ向け設定手順](https://developers.google.com/identity/protocols/oauth2/native-app)
2. 登録する OS ユーザーの端末を開きます．
   Windows ではユーザーごとの暗号化機能（DPAPI）で連携情報を保護し，WSL2 ではユーザーの保管庫（Secret Service）に保存します．
   WSL2 では `busctl` と `flock`，および `/usr/bin/python3` の `dbus` モジュールが必要です．
   既定の保管庫を用意し，ロック中のエラー `3203` が出た場合は解錠して同じ操作をやり直してください．
   Windows と WSL2 を両方使う場合は，それぞれで登録します．
3. リポジトリのルートでビルドし，初回の `auth login` に `--client-file` で設定 JSON のパスを渡します．
   下のパスは自分のファイルに置き換えてください．

   ```bash
   npm run build
   node dist/src/index.js auth login --client-file "/path/to/desktop-client.json"
   ```

4. 端末に表示された URL を同じ PC のブラウザーで開き，登録したいチャンネルを選んで YouTube の読み取りに同意します．
   ブラウザーから同じ PC で待機中の CLI に結果が戻ります．
   チャンネルの照合と保存が成功すると，端末にチャンネル ID が表示され，最初の 1 件が使用中になります．
   同意後に `3205` が表示された場合は，登録するチャンネルを特定できていません．
   対象のチャンネルを確認してログインをやり直してください．

### チャンネルの追加・切り替え・一括解除

初回登録後は，リポジトリのルートで目的に合うコマンドを実行します．

| 操作                             | コマンド                             | 結果                                                                                                            |
| -------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| チャンネルの追加・再連携         | `node dist/src/index.js auth login`  | 保存済みのクライアント設定で同意画面を開けます．別のチャンネルを追加しても，使用中の選択は維持されます．        |
| 使用中のチャンネルを切り替える   | `node dist/src/index.js auth use`    | 一覧で名前と ID を確認し，番号を入力します．現在の選択には `[active]` が付きます．                              |
| この環境の全チャンネルを解除する | `node dist/src/index.js auth logout` | 全登録を使用停止にし，Google 側で認可の取り消しを確認したものから，保管庫からチャンネルの認可情報を削除します． |

一括解除で通信が失敗した場合や，操作を途中で中断した場合は，同じ環境で `auth logout` を再実行してください．
解除後もクライアント設定は保存されるため，再連携には `--client-file` を付けずに `auth login` を使います．
同じ Google アカウントと Google Cloud プロジェクトで連携した別環境でも，Google 側の取り消しにより再連携が必要になる場合があります．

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
`node --version` で，登録前に Node.js 24 系，または 26 以降を利用できることを確認してください．

登録内容は次のコマンドで確認できます．

```bash
codex mcp list
```

これは設定の一覧を表示するコマンドです．
接続と Tool の実行はクライアント側で別途確認してください．
登録名 `youtube` を既に使用している場合は，別の名前を選んでください．

### npm 配布版を npx で登録する場合

公開 npm パッケージ `@bird-at-nemo/youtube-mcp-server@0.3.0` を，`npx` で起動できます．
リポジトリの取得，`npm ci`，ビルド，`.env` の作成は不要です．
API キーの取得方法は [API キーの設定](#api-キーの設定)を参照してください．
MCP クライアントに起動方法と API キーを保存すると，接続時にクライアントが stdio サーバーを起動します．

クライアントが `npx` を実行する環境には，Node.js（24 系，または 26 以降）と npm が必要です．
ターミナルと MCP クライアントでは PATH が異なる場合があるため，クライアントからも対応する版の Node.js が使われることを確認してください．
初回のパッケージ取得にはネットワーク接続が必要です．

起動コマンド・引数・環境変数を UI で入力できるクライアントでは，次の内容を保存します．

| 設定項目                    | 値                                             |
| --------------------------- | ---------------------------------------------- |
| 起動コマンド                | `npx`                                          |
| 引数（順番どおりの 2 項目） | `-y`，`@bird-at-nemo/youtube-mcp-server@0.3.0` |
| 環境変数                    | `YOUTUBE_API_KEY` に自分の API キーを設定      |

`mcpServers` 形式に対応するクライアントの設定ファイルでは，次のように `npx` とパッケージ名を指定します．
`replace_with_your_api_key` は自分の API キーに置き換えてください．

```json
{
  "mcpServers": {
    "youtube": {
      "command": "npx",
      "args": ["-y", "@bird-at-nemo/youtube-mcp-server@0.3.0"],
      "env": {
        "YOUTUBE_API_KEY": "replace_with_your_api_key"
      }
    }
  }
}
```

`-y` は必要なパッケージの取得確認を省略し，`@0.3.0` はサーバーパッケージの版を指定します．
`env` は起動するサーバーへ API キーを渡します．
スタック内の位置を元の TypeScript に対応付けたい場合は，
任意で環境変数 `NODE_OPTIONS` に `--enable-source-maps` を追加できます．

Codex の登録コマンドを使う場合は，次のように登録できます．
API キーの入力は画面に表示されません．

```bash
read -r -s -p 'YouTube API キー: ' youtube_mcp_api_key
printf '\n'
codex mcp add youtube --env "YOUTUBE_API_KEY=$youtube_mcp_api_key" -- npx -y @bird-at-nemo/youtube-mcp-server@0.3.0
unset youtube_mcp_api_key
```

`read -r -s` は入力されたキーをシェル変数へ受け取り，`-s` により入力を表示しません．
`--env` はサーバー起動時の環境変数として登録し，`unset` はシェル変数を削除します．
API キーは Codex の設定に保存されます．
既に `youtube` を登録している場合は，別の登録名を選んでください．

登録後はクライアントから接続し，Tool 一覧に `get-video-info` と `get-video-transcript` が表示されることを確認してください．
`get-video-info` に公開動画の URL または ID を渡すと，動画情報を取得できます．
`get-video-transcript` の `video` に字幕のある公開動画の URL または ID を渡すと，時刻付き字幕の最初のページを取得できます．

## MCP Inspector で動作確認

以下は，リポジトリから起動するサーバーの確認手順です．
「初回セットアップ」と「API キーの設定」を完了した後，次を実行します．

```bash
npm run inspect
```

サーバーをビルドし，`.env` を読み込む起動コマンドを指定して MCP Inspector を起動します．

1. ターミナルに表示された URL をブラウザーで開き，stdio サーバーに接続します．
2. Tool の一覧に `get-video-info`，`get-video-transcript`，`list-my-playlists`，`list-playlist-items` の 4 本が表示されることを確認します．
3. `get-video-info` の `videos` に，`{ "video": "公開動画の URL または ID" }` を要素とする配列を指定し，動画情報を確認します．
4. `get-video-transcript` の `video` に，字幕のある公開動画の URL または ID を一つ指定し，時刻と本文を確認します．
5. `nextCursor` が文字列なら，その値だけを `cursor` に渡して次のページを確認します．
   `nextCursor` が `null` になったら完了です．
6. 再生リストを確認する場合は，端末で Google と連携し，[再生リストを読む手順](#再生リストを読むリポジトリ版)に従います．

終了時は接続を閉じ，ターミナルで `Ctrl+C` を押します．

動画情報と再生リストの確認は実際の YouTube Data API を，字幕の新規取得は実際の YouTube を使用します．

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
不正な値，未知のオプション，余分な位置引数は，`stderr` へ `reason: 'INVALID_ARGUMENTS'` を記録し，終了コード `1` で終了します．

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

## ログ

ログは `stderr` に 1 行 1 件の JSON として出力し，`stdout` は MCP 通信だけに使います．
`LOG_LEVEL` には `debug`・`info`・`warn`・`error` を指定でき，未設定・空・不正な値は `info` とします．
Tool の開始，YouTube API 通信，字幕の実行ファイル準備・一覧取得・本文取得の段階を確認するには，`LOG_LEVEL=debug` を設定します．
出力する文字列値に含まれる API キーは `[Redacted]` に置き換えます．
イベント，出力項目，伏字の範囲，終了時の扱いは [ログの仕様](docs/logging.md) を参照してください．

## エラー応答

Tool の実行の共通処理 `runTool` が生成する失敗応答には，`isError: true` と公開用の説明・数値コードを含むテキストを返します．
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
| `3012` | YouTube API が `language` の言語コードを拒否した                     |
| `9001` | Tool 処理中の想定外のエラー                                          |

YouTube API の HTTP 非成功応答では，本文の読み取り・解析が失敗または期限切れになっても，HTTP ステータスによる分類を維持します．

`1001`・`1002` はサーバー起動時の設定エラー，`9002`・`9003` は MCP／HTTP の障害としてログに記録する番号です．
上の Tool の失敗応答とは区別します．
数値コードは v1.0.0 で確定するまで暫定とします．

`videos` の欠落，0 件または 51 件以上の配列，`video` の欠落や文字列以外の値，定義にないキーは，
`handleGetVideoInfo` の実行前に MCP SDK が拒否します．
`-1` 未満または小数の `descriptionMaxChars`，形式が不正な `language` も同様です．
この場合は SDK の入力検証エラーを返し，アプリケーションのエラー番号は付けません．
要求の中止や接続切断は通常の失敗応答へ変換せず，中止を SDK へ伝えます．

`get-video-transcript` は，動画の URL・ID の不正（`2001`〜`2005`）を要求全体の失敗として返します．
入力キーの両方を渡した場合，どちらも渡さなかった場合，型やキーが定義と違う場合は SDK が拒否します．
字幕の要求で使う主な番号は次のとおりです．

| 番号           | 原因・対応                                                                |
| -------------- | ------------------------------------------------------------------------- |
| `2006`         | カーソルの形式または位置が不正．直前の `nextCursor` をそのまま渡す        |
| `3101`         | 字幕取得用の実行ファイルを準備できない                                    |
| `3102`・`3103` | 字幕一覧の取得に失敗した，または一覧の応答が不正                          |
| `3104`〜`3106` | 配信状態を判定できない，配信中・配信予定，またはアーカイブ処理中          |
| `3107`・`3108` | 必要な字幕一覧がない，または候補の適格性を判定できない                    |
| `3109`         | 一覧を取得して判定した結果，対象となる字幕がない                          |
| `3110`・`3111` | 選んだ字幕に取得可能な WebVTT がない，または字幕本文の取得に失敗した      |
| `3112`〜`3114` | 取得処理の出力上限超過，WebVTT のサイズ上限超過，または WebVTT の形式不正 |
| `3115`・`3116` | 1 ページを応答上限内に収められない，または字幕 1 件が保持容量を超えた     |
| `3117`         | 保存済みの字幕を参照できない．`video` で取得し直す                        |
| `3118`         | 字幕の要求全体が 50 秒の期限を超えた．初回は実行ファイルの準備時間も含む  |

## 開発

| 文書                                       | 内容                                                 |
| ------------------------------------------ | ---------------------------------------------------- |
| [開発手順](docs/development.md)            | テスト，開発コマンド，コードの規約，コミット時の検査 |
| [構成と内部 API](docs/architecture.md)     | 責務分担と，エラー生成・ログ記録の API               |
| [テストとケース管理](docs/testing.md)      | ケースの定義，ID の照合，一覧の生成                  |
| [依存パッケージ一覧](docs/dependencies.md) | 直接依存の用途と更新時の確認事項                     |
| [ログの仕様](docs/logging.md)              | イベント，出力項目，伏字，終了時の扱い               |

## ライセンス

YouTube MCP Server 本体は [MIT License](LICENSE) で配布します．

### 字幕取得用の yt-dlp

字幕機能は，npm パッケージとは別に，利用者の環境で `yt-dlp` の公式実行ファイル（固定版 `2026.10.26`）を GitHub Releases から取得します．
`yt-dlp` 自体のソースコードには `Unlicense` が適用されます．
第三者のコードを含む公式実行ファイル全体には `GPL-3.0-or-later`（GNU GPL 第 3 版以降）が適用されます．
詳細は [公式のライセンス説明][yt-dlp-license] と [同梱部品のライセンス一覧][yt-dlp-third-party-licenses] を参照してください．

[yt-dlp-license]: https://github.com/yt-dlp/yt-dlp/blob/2026.10.26/README.md#licensing
[yt-dlp-third-party-licenses]: https://github.com/yt-dlp/yt-dlp/blob/2026.10.26/THIRD_PARTY_LICENSES.txt
