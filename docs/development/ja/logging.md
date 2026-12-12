# ログの仕様

[English](../logging.md)

この文書は，サーバーが出力するログの読み方と，秘密情報・終了時の扱いを説明します．
導入と起動の手順は [README](../../../README.ja.md)，Tool のエラー応答の読み方は [エラー番号と対処](../../guides/ja/errors.md) を参照してください．
ログを記録するコードの書き方は [構成と内部 API](./architecture.md) を参照してください．

## イベント

ログは Pino を使い，`stderr` に 1 行 1 件の JSON として出力します．
`LOG_LEVEL` は前後の空白を除去した `debug`・`info`・`warn`・`error` を受け付け，
未設定・空・不正な値は `info` とします．
設定はロガーの初回呼び出し時に読み込み，以後の環境変数の変更は反映しません．
Tool の実行を開始した `runTool` は，完了時に `tool.completed` を 1 件記録し，失敗の場合も同じログにエラーを含めます．
成功時は `info`，失敗時はエラーの分類に対応する `info`・`warn`・`error` を使います．
実行中にクライアントからの中止を確認した場合は，`info` で `outcome: cancelled` を記録します．
`get-video-info` では，個別の入力のエラーや取得できない動画を含む結果も，Tool 全体では成功として記録します．
API が返した動画の項目が不正な場合は，問題の位置と固定の説明を `youtube.response.item_invalid` として `warn` で動画ごとに記録します．
Tool の開始，YouTube API や字幕取得の各段階の開始・完了を確認する場合は，`LOG_LEVEL=debug` を設定します．
API キーの設定を確認できた場合は `server.starting`，終了処理の開始時には `server.stopping` を `info` で記録します．
設定・起動の失敗は `server.startup_failed`，MCP の実行時障害は `mcp.runtime_failed` を `error` で記録します．
HTTP の待受完了は `server.started`，開始後の HTTP サーバー障害は `server.runtime_failed` で記録します．
起動後の未捕捉の例外と Promise の拒否も，`server.runtime_failed` を `error` で記録します．
設定した最低レベル未満のログは出力しません．

同じ Tool 呼び出しのログには，同じ `logContextId` と `toolName` が付きます．
並行する呼び出しは別の ID になり，起動・終了など Tool の外のログにはこれらの項目を付けません．

### 字幕取得のログ

`get-video-transcript` の初回は `video` で字幕を取得します．
`toolName` が `get-video-transcript` のログを選び，同じ `logContextId` をたどると，その要求で実行した段階が分かります．
`variables.stage` の値は，実行ファイルの準備が `prepare`，字幕一覧の取得が `list`，選択した字幕本文の取得が `download` です．

| イベント                               | レベル  | 読み方                                                                                                            |
| -------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------- |
| `transcript.stage.started`             | `debug` | `variables.stage` が示す段階を開始した．                                                                          |
| `transcript.stage.completed`           | `debug` | 同じ段階の `outcome` は `success`・`failure`・`cancelled` のいずれか．`durationMs` はその段階の所要時間．         |
| `transcript.conversion.segment_errors` | `warn`  | 初回の字幕変換で異常のあった区間がある．`variables.affectedSegmentCount` は取得した字幕全体の該当区間数．         |
| `transcript.cleanup.unconfirmed`       | `warn`  | `variables.stage` が示す `list` または `download` の後片付けを確認できなかった．該当した段階ごとに 1 件記録する． |

`prepare` は保存済みの実行ファイルを照合して再利用する場合にも記録されます．
このイベントだけで再ダウンロードの有無は判定できません．
`list` の完了が `failure` なら，字幕本文の取得には進みません．
候補の選択に動画の既定音声言語が必要な場合は，同じ要求に `youtube.request.started` と `youtube.request.completed` も現れます．
続きの `cursor` 要求は保持済みの字幕を読むため，字幕取得の段階別ログは出ません．

字幕要求の 50 秒の期限に達した場合，Tool 全体の失敗は `tool.completed` にコード `3118` で記録されます．
その期限で中止された段階の `transcript.stage.completed` には `outcome: cancelled` が付きます．

例えば字幕の 10 区間のうち 2 区間で時刻を読み取れなかった場合，`variables.affectedSegmentCount` は `2` です．
その字幕からページを返せた場合，`tool.completed` の `outcome` は `success` になります．
後片付けは応答後も続くため，`transcript.cleanup.unconfirmed` が `tool.completed` より後に現れることがあります．

### 動画解析のログ

`analyze-video` が Gemini に要求を送ると，同じ `logContextId` のログに次のイベントが加わります．
Gemini に送る前に終わった呼び出し（`3401`，`2011`，`3005`，`3411` など）では，これらのイベントは出ません．

| イベント                    | レベル  | 読み方                                                                                                                                                                            |
| --------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gemini.analysis.started`   | `debug` | Gemini への要求を送り始めた．                                                                                                                                                     |
| `gemini.analysis.completed` | `info`  | 要求が終わった．`outcome` は `success`・`failure`・`cancelled` のいずれか，`durationMs` は Gemini の要求の所要時間．応答を受け取った場合は `variables` に状態とトークン数が入る． |

応答を受け取った場合の `variables` の項目は次のとおりです．
応答にない値や不正な値は，その項目ごと省きます．

| 項目                    | 意味                                                                         |
| ----------------------- | ---------------------------------------------------------------------------- |
| `interactionStatus`     | 応答の状態（例：`completed`）．短い英小文字の識別子でなければ `unrecognized` |
| `totalInputTokens`      | 動画と文字を合わせた入力のトークン数                                         |
| `inputTokensByModality` | 入力の種類（`video`・`text` など）ごとのトークン数の配列                     |
| `totalOutputTokens`     | 回答のトークン数                                                             |
| `totalThoughtTokens`    | モデルが思考に使ったトークン数                                               |
| `totalCachedTokens`     | キャッシュから読んだ入力のトークン数                                         |
| `totalToolUseTokens`    | ツールの利用に使ったトークン数                                               |

Gemini は，回答が検証で不合格になった応答や，中止の直後に届いた応答にも費用を請求することがあります．
そのため，応答を受け取った場合は，`outcome` が `failure` や `cancelled` でもトークン数を記録します．
キー，質問を含む要求の本文，回答を含む応答の本文は記録しません．

50 秒の期限に達した場合，Tool 全体の失敗は `tool.completed` にコード `3407` で記録され，`gemini.analysis.completed` には `outcome: cancelled` が付きます．
クライアントが中止した場合は，両方のイベントに `outcome: cancelled` が付きます．

Gemini API キーを設定したサーバーは，起動時に環境変数 `GOOGLE_GENAI_DEBUG` が設定されていればこれを取り除き，`gemini.sdk_debug.ignored` を `warn` で記録します．
SDK のデバッグ出力は，キーを含む要求ヘッダーと要求の本文を標準出力に書くためです．

## エラーの記録

失敗ログの `error` には，アプリが分類したエラーの種類名・数値コード・公開用メッセージ・生成時のスタックを記録します．
原因を保持する場合は，その要約も `error.externalCause` に付けます．
原因が `Error` なら名前，文字列・数値のコード，次の原因の要約を記録し，
それ以外なら値そのものではなく `valueType` に `typeof` の結果を記録します．
`null` は `valueType: 'null'` とし，原因が循環する場合は `circular: true` で打ち切ります．
原因の `message`・`stack`・その他の追加属性は，失敗分類にかかわらず記録しません．

## 出力項目

ログを記録した位置と，エラーを生成した位置は別々の項目に記録します．

| 項目                                          | 意味・出力条件                                                                                                 |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `event`・`msg`                                | 出来事の識別名と，整形したログの説明                                                                           |
| `logContextId`・`toolName`                    | Tool 呼び出しごとの UUID と Tool 名．Tool の処理内で付ける                                                     |
| `outcome`・`durationMs`                       | 成功・失敗・中止と所要時間（ミリ秒）．Tool，YouTube API，字幕取得の各段階，Gemini の解析要求の完了ログで付ける |
| `reason`・`exitCode`                          | 終了理由と終了コード．`server.stopping` と起動引数不正時に付ける                                               |
| `source.file`・`source.line`・`source.column` | `logger` のメソッドを呼んだファイルと，1 始まりの行・列．呼び出し位置を取得できなければ `source` 全体を省略    |
| `source.function`                             | `logger` のメソッドを呼んだ関数名．関数名が不明なら空文字                                                      |
| `stack`                                       | `logger` のメソッドを呼んだ時点の呼び出し経路                                                                  |
| `error.name`・`error.code`・`error.message`   | アプリが分類したエラーの種類名・数値コード・公開用メッセージ．エラーの記録時に付ける                           |
| `error.stack`                                 | エラーを作成した時点の呼び出し経路．取得できなければ省略                                                       |
| `error.externalCause`                         | 原因の要約．原因を保持する場合だけ付ける                                                                       |
| `variables`                                   | ログ本文の埋め込みや，エラーの説明に使う変数                                                                   |

`source.file` は実行環境の絶対パスまたはファイル URL です．
ソースマップが利用できる場合は，元の TypeScript の位置へ対応付けます．
ビルド後の起動で `--enable-source-maps` を指定すると，スタック内の位置も TypeScript へ対応付けられます．
`npm start` と `npm run inspect` の起動コマンドには，このオプションを含めています．

## 秘密情報の伏字

ロガーの初期化時に `YOUTUBE_API_KEY` と `YOUTUBE_MCP_GEMINI_API_KEY` を読み取り，前後の空白を除去した値が空でなければ，
出力 JSON の文字列値に含まれる完全一致部分を `[Redacted]` に置き換えます．
プロパティ名，キーのエンコード形，その他の秘密情報は除去しないため，ログへ渡す内容は公開可能な情報に限定します．

## 出力の保証と終了

出力は非同期とし，未出力バッファの上限は 256 KiB です．
`EAGAIN`・`EBUSY` による一時的な出力障害は最大 3 回再試行し，未出力データを書き出せたときに回数を戻します．
容量超過では新しいログを捨て，初期化失敗や回復できない出力障害ではログを停止し，再初期化しません．
ログの整形や JSON への変換に失敗した場合は，その 1 件だけを捨てます．
終了要求を受けた時点で，1 秒後に残る処理を打ち切るタイマーを設定します．
接続の終了処理とそのエラー記録を終え，実行中の Tool が成功・失敗・中止のいずれかで終了するまで待ちます．
字幕取得で登録した後片付けが残っていれば，その完了を待ってからログの新規受付を止め，受付済みログを出力します．
接続・Tool・字幕の後片付け・ログの終了待ちには，終了要求時に設定した共通の 1 秒期限を適用します．
この期限はイベントループが動作することを前提とし，CPU 占有などによる遅延を含む厳密な終了時間は保証しません．
ログの保存成功は Tool の応答条件にしません．
stdio の通常の接続終了は終了コード `0`，設定・起動失敗は `1`，SIGINT は `130`，SIGTERM は `143` です．
HTTP は個別要求の終了でプロセスを終了せず，待受障害は終了コード `1` で停止します．
起動後の未捕捉の例外と Promise の拒否は，理由 `UNEXPECTED_ERROR`，終了コード `1` で停止します．
既に非ゼロの終了コードが設定されている場合は，その値を優先します．
