# Windows・WSL2 での接続と Google 連携

[English](../connections.md)

以下の `npx` コマンドで，npm 配布版の v1.9.0 を起動できます．
各 Tool の引数と出力は [Tool リファレンス](./tools.md) を参照してください．
以前の版を使う場合は，該当する版の接続ガイド（[v1.8.0][connections-v18]，[v1.7.0][connections-v17]，[v1.6.0][connections-v16]，
[v1.4.0][connections-v14]，[v1.3.0][connections-v13]，[v1.2.0][connections-v12]，
[v1.1.0][connections-v11]，[v1.0.0][connections-v10]）を参照してください．

[connections-v18]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.8.0/docs/guides/ja/connections.md
[connections-v17]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.7.0/docs/guides/ja/connections.md
[connections-v16]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.6.0/docs/guides/ja/connections.md
[connections-v14]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.4.0/docs/guides/ja/connections.md
[connections-v13]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.3.0/docs/guides/ja/connections.md
[connections-v12]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.2.0/docs/guides/ja/connections.md
[connections-v11]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.1.0/docs/guides/ja/connections.md
[connections-v10]: https://github.com/MKoichiro/youtube-mcp-server/blob/v1.0.0/docs/guides/ja/connections.md

## サーバーを動かす環境を選ぶ

Windows でサーバーを起動するなら Windows の Node.js と npm を，WSL2 で起動するなら WSL2 内のものを使います．
必要な Node.js は 24 系または 26 以降です．
サーバーを起動する環境で `node --version` を実行すると，使用する版を確認できます．
以下のコマンドでは，`npx` がその環境でパッケージを取得し，起動します．
`-y` は初回取得の確認を省く指定です．
クライアントの設定例は [README の npm 配布版の登録手順](../../../README.ja.md#npm-配布版を-npx-で登録する場合) を参照してください．

サーバーの起動には，YouTube Data API v3 を有効にしたプロジェクトの API キーを `YOUTUBE_API_KEY` に設定します．
`analyze-video` を使う場合は，Gemini API キーを `YOUTUBE_MCP_GEMINI_API_KEY` にも設定します．
字幕一覧と本文の取得には，サーバーが `yt-dlp` を保存・実行できるユーザーキャッシュと，初回ダウンロード時に GitHub Releases へ接続できる環境も必要です．

| 対象                                                                   | Tool                                                                   | 必要な Google 連携                                                                  |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 公開動画・チャンネル・再生リストの検索                                 | `search-youtube`                                                       | 不要．連携済みでもサーバーの `YOUTUBE_API_KEY` を使う                               |
| 公開動画の情報                                                         | `get-video-info`                                                       | 不要                                                                                |
| 公開動画の字幕一覧と本文                                               | `list-video-subtitles`，`get-video-transcript`                         | 不要                                                                                |
| 指定したチャンネルの公開リスト一覧                                     | `list-channel-playlists`                                               | 不要．連携済みでもサーバーの API キーを使う                                         |
| 公開リスト，URL または ID が分かる限定公開リストの収録項目             | `list-playlist-items`                                                  | YouTube が API キーでの読み取りを許可したリストでは不要                             |
| 本人の所有リスト，高評価動画，非公開リストの収録項目                   | `list-my-playlists`，`list-my-liked-videos`，`list-playlist-items`     | 使用中のチャンネルの読み取り権限                                                    |
| 本人のリストの作成・動画追加                                           | `create-playlist`，`add-videos-to-playlist`                            | 使用中のチャンネルの読み書き権限                                                    |
| 選択中のチャンネルが作成したリストの編集・削除，指定した収録項目の削除 | `update-playlist`，`delete-playlist`，`remove-videos-from-playlist`    | 所有チャンネルの読み書き権限                                                        |
| 公開された親コメントと返信の取得                                       | `list-comment-threads`，`list-comment-replies`                         | 公開動画の場合も，閲覧に使うチャンネルの `youtube.force-ssl`                        |
| チャンネルの公開詳細                                                   | `get-channel-info`                                                     | 不要．サーバーの API キーを使う                                                     |
| 使用中のチャンネルの詳細と登録先一覧                                   | `get-my-channel-info`，`list-my-subscriptions`                         | 使用中のチャンネルの読み取り権限                                                    |
| 相手を指定した登録確認                                                 | `check-my-subscriptions`                                               | 使用中のチャンネルの読み取り権限．ハンドルの解決と相手の存在確認には API キーも使う |
| 連携済みの名義を確認する                                               | `list-connected-channels`                                              | 保管庫から ID を読み，公開名には API キーを使う．未連携なら空の一覧                 |
| 投稿・返信・本人の投稿の編集と削除                                     | `post-comment`，`reply-to-comment`，`update-comment`，`delete-comment` | 投稿名義の `youtube.force-ssl`                                                      |
| 自分が所有する手動順のリスト内で 1 件の収録項目を移動                  | `move-playlist-item`                                                   | 所有チャンネルの `youtube.force-ssl`                                                |
| 公開動画の映像と音声の解析                                             | `analyze-video`                                                        | 不要．Gemini API キーが必要                                                         |

`list-playlist-items` にリストの URL または ID を渡すと，最初のページは API キーで取得を試みます．
YouTube がリストへのアクセス拒否またはリストが見つからないと返したときだけ，同じページを使用中のチャンネルの認可で一度試します．
API キー自体のエラーや割り当て上限に達した場合は，そのエラーを返します．

Google 連携には，デスクトップアプリ用の OAuth クライアント設定 JSON，同意に使うブラウザー，サーバーを起動する OS ユーザーの保管庫が必要です．
Windows と WSL2 の保管庫は別です．
両方で Google 連携が必要な操作を使う場合は，それぞれの環境で連携します．

### 自分の登録先を調べる

使用中のチャンネルに有効な読み取り権限があれば，詳細の取得，登録先の一覧，登録状況の確認にそのまま使えます．
追加の環境変数は不要です．

1. [list-connected-channels](./tools.md#list-connected-channels) で連携済みの自分の名義と `activeChannelId` を確認します．
2. 必要ならサーバーと同じ環境で `auth use` を実行し，登録した側のチャンネルを選びます．
3. [list-my-subscriptions](./tools.md#list-my-subscriptions) でその名義の登録先を取得します．
   名義を切り替えたら，前の名義の `cursor` を使わず先頭から取得します．

特定の相手への登録状況だけを調べる場合は，手順 3 の代わりに [check-my-subscriptions](./tools.md#check-my-subscriptions) を使います．
未連携時は自分の詳細・登録先一覧・登録確認が `3201` で失敗します．
連携後に登録先が 0 件のときは，登録先一覧が成功し，`subscriptions` が空配列になります．

## クライアントから起動する（stdio）

stdio は，MCP クライアントがサーバーを子プロセスとして起動し，標準入力と標準出力で通信する方式です．
クライアントのローカル MCP サーバー設定で，起動環境に合うコマンドを選び，表の引数を順に一つずつ指定します．

| サーバーを起動する環境 | コマンド  | 引数（左から順に指定）                                                |
| ---------------------- | --------- | --------------------------------------------------------------------- |
| Windows                | `cmd.exe` | `/d`，`/c`，`npx.cmd`，`-y`，`@bird-at-nemo/youtube-mcp-server@1.9.0` |
| WSL2（Ubuntu）         | `npx`     | `-y`，`@bird-at-nemo/youtube-mcp-server@1.9.0`                        |

Windows の `/d` はコマンドプロンプトの自動実行設定を無効にし，`/c` は `npx.cmd` を実行して終了します．
クライアントのサーバー用環境変数に `YOUTUBE_API_KEY` を設定し，接続します．
v1.9.0 では，Google 連携前でも stdio と Streamable HTTP の両方で 26 本の Tool が表示されます．

[字幕一覧](./tools.md#list-video-subtitles) と [字幕本文](./tools.md#get-video-transcript) はどちらも Google 連携不要です．
本文の初回で `languages` を省略し，選んだ種類の取得候補に既知の言語タグが 2 種類以上ある場合だけ，
サーバーの `YOUTUBE_API_KEY` で動画の既定音声言語を調べます．
一覧と本文の続きではこの照会を行いません．

HTTP のどちらのセッション方式でも使える Tool は同じです．
Google 連携の状態に応じて，実行できる操作が決まります．

旧版から更新するには，起動引数のパッケージ指定を `@bird-at-nemo/youtube-mcp-server@1.9.0` に変更します．
設定を保存して，クライアントからサーバーを再起動してください．
[search-youtube](./tools.md#search-youtube) と [get-channel-info](./tools.md#get-channel-info) は Google 連携前でも使えます．

まず `get-video-info` に次の引数を渡します．
公開動画の `result.title` が返れば，サーバーの起動に加えて YouTube API への接続も確認できます．

```json
{ "videos": [{ "video": "dQw4w9WgXcQ" }] }
```

## 端末で起動して URL に接続する（Streamable HTTP）

HTTP では利用者が先にサーバーを起動し，MCP クライアントに接続先 URL を登録します．
`YOUTUBE_API_KEY` はサーバーを起動する端末に設定します．
次の例の `replace_with_your_api_key` は自分のキーに置き換えてください．

Windows の PowerShell で起動する場合は，次を実行します．

```powershell
$env:YOUTUBE_API_KEY = 'replace_with_your_api_key'
npx.cmd -y '@bird-at-nemo/youtube-mcp-server@1.9.0' --transport http
```

WSL2 の Bash で起動する場合は，次を実行します．

```bash
export YOUTUBE_API_KEY='replace_with_your_api_key'
npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0' --transport http
```

`--transport http` が HTTP を選ぶ指定です．
端末の標準エラー出力に `server.started` が出たら，その端末を開いたままにします．
同じ環境の MCP クライアントで Streamable HTTP を選び，`http://127.0.0.1:3000/mcp` を登録します．
接続後は stdio と同じ引数で Tool を呼べます．
サーバーを止めるには，起動した端末で `Ctrl+C` を押します．
更新時は旧版のサーバーを停止し，上記の環境に合うコマンドで起動してから，クライアントを再接続します．

### HTTP での再接続とキャンセル

確認した二つの MCP プロトコル版は同じ URL で接続できます．
`2025-11-25` では，クライアントは初期化時に受け取った `Mcp-Session-Id` を保持し，キャンセルを含む後続の要求に付けます．
セッション失効時やサーバーの再起動後は，再接続して新しいセッションを開始します．
`2026-07-28` では，クライアントは対象の HTTP 応答ストリームを閉じて要求をキャンセルします．

キャンセルや切断を検知すると，サーバーは後続の動画追加や収録項目の削除を止めます．
結果を受け取れなくても，送信済みの書き込みが YouTube に反映されている場合があります．
開始時と同じチャンネルで再接続し，元のリスト ID の状態を確認してください．
収録項目の削除が中断した場合は，リストを検索し直し，選んだ `playlistItemId` のうち残っている分だけを指定します．
移動の場合は元のリストを読み直し，指定した `playlistItemId` の現在位置を確認して，再度の移動が必要かを判断します．
操作ごとの確認先は [エラーガイド](./errors.md) を参照してください．

### ポートや接続元を変更するとき

| サーバーの環境変数     | 未設定時の値                | 用途                                                               |
| ---------------------- | --------------------------- | ------------------------------------------------------------------ |
| `HTTP_PORT`            | `3000`                      | `1`〜`65535` の待受ポート．変更したらクライアントの URL も合わせる |
| `HTTP_ALLOWED_HOSTS`   | `localhost,127.0.0.1,[::1]` | HTTP 要求の `Host` に許可するホスト名                              |
| `HTTP_ALLOWED_ORIGINS` | `localhost,127.0.0.1,[::1]` | HTTP 要求に `Origin` がある場合に許可するホスト名                  |

許可リストを指定すると，既定の一覧を置き換えます．
ホスト名をカンマで区切り，スキーム，ポート番号，ワイルドカードは含めません．
たとえば `HTTP_PORT=3100` なら，接続先は `http://127.0.0.1:3100/mcp` です．
`/mcp` 以外のパスは `404`，許可リストに合わない `Host` や `Origin` は `403` になります．

サーバーは `127.0.0.1` で待ち受けます．
許可リストを変更しても，待受アドレスは変わりません．
外部のクライアントを接続する場合は，サーバーに届くまでの経路で利用者を認証する必要があります．
Google での同意は，選んだチャンネルの権限でサーバーが YouTube にアクセスすることを許可します．

## Google と初回連携する

1. Google Cloud で YouTube Data API v3 を有効にし，デスクトップアプリ用の OAuth クライアントを作成します．
   設定 JSON をダウンロードし，自分だけが読める場所に保存します．
2. MCP サーバーと同じ OS ユーザーで別の端末を開き，下記の保管庫を用意します．
3. その端末で初回ログインを実行し，`--client-file` に設定 JSON のパスを渡します．
   認証コマンド単体の実行には `YOUTUBE_API_KEY` は不要です．

| 環境           | Google 連携の保存先と準備                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Windows        | Windows PowerShell とユーザー単位の暗号化機能 DPAPI を使い，`LOCALAPPDATA` 配下に連携記録を保存します                                                                    |
| WSL2（Ubuntu） | ユーザーの D-Bus セッションに，Secret Service の既定の保管庫を用意して解錠します．`/usr/bin/busctl`，`/usr/bin/flock`，`/usr/bin/python3` の `dbus` モジュールが必要です |

Windows の PowerShell では，保存した設定 JSON のパスを次のように指定します．

```powershell
npx.cmd -y '@bird-at-nemo/youtube-mcp-server@1.9.0' auth login --client-file 'C:\path\to\desktop-client.json'
```

WSL2 の Bash では，WSL2 から読めるパスを指定します．

```bash
npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0' auth login --client-file '/path/to/desktop-client.json'
```

端末に表示された URL を同じ PC のブラウザーで開き，登録したいチャンネルを選んで YouTube の読み書き権限（`youtube.force-ssl`）に同意します．
WSL2 から始めた場合も Windows のブラウザーを使えます．
ブラウザーから端末へ結果が戻り，登録が成功すると，端末にチャンネル ID が表示されます．
最初の登録が使用中になります．
起動中の MCP クライアントから `list-my-playlists` に `{}` を渡すと，そのチャンネルが所有する再生リストを確認できます．

## 既存のチャンネル登録を使う

以前に付与した `youtube.force-ssl` が有効なら，同じ OS ユーザーと保管庫でその連携を引き続き使えます．
v1.9.0 では，その権限でコメントの取得・投稿・返信，自分の投稿の編集・削除，自分の再生リストの変更ができます．
v1.0.0 の読み取り専用連携を使っていて，コメントの取得・書き込みや再生リストの変更が必要な場合は，次の手順で再連携します．

1. 既存のチャンネル登録はそのまま使います．
   読み取り専用の認可が有効な間は，使用中のチャンネルの詳細や登録先，所有リスト，高評価動画，非公開リストの収録項目を読めます．
   その認可でコメントを取得すると `3236`，コメントや再生リストに書き込むと `3233` が返ります．
   どちらも YouTube へ要求を送る前に権限を確認します．
2. サーバーと同じ環境で `npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0' auth login` を実行します．
   Windows の PowerShell では `npx` を `npx.cmd` に置き換えます．
   保存済みのクライアント設定を使って同意画面が開きます．
   ブラウザーで **以前と同じ YouTube チャンネル** を選び，読み書きに同意し，端末に表示されたチャンネル ID を確認します．
3. 起動中のサーバーは次のコメントの取得・書き込みや再生リストの変更から新しい権限を使えます．
   再起動後も同じ認可を使えます．
   同意を中断した場合や書き込み権限を確認できなかった場合は，従来の登録が残ります．
   元の認可が有効な間はリストの読み取りを続けられます．

## チャンネルを追加する・切り替える・一括解除する

サーバーと同じ環境の端末で，`npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0'` の後ろに目的に合う引数を付けます．
たとえば，使用中のチャンネルを切り替えるには `npx -y '@bird-at-nemo/youtube-mcp-server@1.9.0' auth use` を実行します．
Windows の PowerShell では `npx.cmd` を使います．

| やりたいこと                 | 引数          | 操作後の状態                                                                                                                          |
| ---------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| チャンネルの追加・再連携     | `auth login`  | 保存済みのクライアント設定で同意画面を開きます．別のチャンネルを追加しても，それまでの使用先を維持します                              |
| 使用するチャンネルの切り替え | `auth use`    | 名前・ID を確認し，候補の番号を入力します．現在の選択には `[active]` が付きます．次に Google 連携を使う要求から新しい選択が使われます |
| この環境の全チャンネルの解除 | `auth logout` | 全登録の使用を停止し，Google 側で取り消しを確認できたものから，保管庫のチャンネル認可を削除します                                     |

切り替え後は，起動中のサーバーでも `list-my-playlists` に `{}` を渡して新しいチャンネルの先頭から取得します．
チャンネルの切り替えや一括解除の後も，`search-youtube` で検索できます．
直前の検索結果の `nextCursor` が文字列なら，その値を `cursor` に指定し，ほかの引数を省くと続きを取得できます．
一括解除後も，`list-channel-playlists` で指定したチャンネルの公開リストを一覧できます．
公開動画の情報，字幕一覧と字幕本文，API キーで読める公開・限定公開リストの収録内容も引き続き取得できます．
API キーで読み始めたリストは，チャンネルを切り替えても同じカーソルで続きが読めます．
Google 連携で読み始めたリストは，元のチャンネルを選択したまま続きを取得します．
親コメントと返信では，他のチャンネルの投稿を読む場合も，前のページと同じ閲覧チャンネルを使います．
閲覧チャンネルを切り替えたら，各コメント一覧 Tool の初回引数で先頭ページから取得してください．
同じ環境で再連携するときは，クライアント設定が保存されているため `--client-file` を付けずに `auth login` を実行します．

### コメントを書く名義を確認する

1. サーバーの環境で [list-connected-channels](./tools.md#list-connected-channels) を呼び，`activeChannelId` と一致する行を確認します．
   公開名が同じ場合や名前を取得できない場合は ID で区別します．
   空の一覧なら，投稿に使うチャンネルで Google と連携します．
2. 名義を変える場合は，同じ環境・OS ユーザーの端末で上の `auth use` を実行します．
   MCP から名義を切り替えることはできません．
   切り替えたら一覧を取り直してください．
3. 投稿先・名義・操作内容について利用者の同意を得て，確認した ID を `expectedActiveChannelId` に指定します．
   受付時に異なる名義なら `3237`，処理中に切り替わった場合は `3210` で書き込みを中止します．
   どちらも新しい名義に自動で置き換えず，利用者に確認し直してください．

有効な `youtube.force-ssl` の連携をそのまま使えます．
権限不足はコメントの取得が `3236`，書き込みが `3233` です．
Google 連携への同意とは別に，[操作ごとの同意](./tools.md#書き込む前の確認) が必要です．

## 連携が使えなくなったとき

| 症状                                                                      | 復旧操作                                                                                                                            |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| WSL2 の再起動後に `3203` が出る                                           | サーバーと同じユーザーの保管庫を解錠し，同じ MCP 接続から一覧を再試行します                                                         |
| 未連携を示す `3201` が出る                                                | サーバーを起動した OS・ユーザーを確認し，その環境で表示されたログイン操作を行います                                                 |
| コメント取得で `3236`，書き込みで `3233` が出る                           | サーバーの OS ユーザーで `auth login` を実行し，同じ YouTube チャンネルを選んで `youtube.force-ssl` に同意します                    |
| 切り替え後のリストのカーソルで `2008`，コメントのカーソルで `2010` が出る | 一覧の取得時は，使用先を確認してそのチャンネルの先頭ページから取得します．一覧の取得中に切り替わり `3210` が出た場合も同様です      |
| 一括解除を中断した，または取り消しが未確認になった                        | 同じ環境で `auth logout` を再実行し，残りの解除を完了します                                                                         |
| 別環境で解除した後に `3202` が出る                                        | 同じ Google アカウントと Cloud プロジェクトでは取り消しが別環境にも及ぶ場合があります．引き続き使う環境で `auth login` を実行します |

`add-videos-to-playlist` の途中でチャンネルが切り替わった場合，すでに送信した動画は追加されている可能性があります．
返された各項目の結果と元の追加先リストを確認し，引き続き追加する動画を判断してください．
全件を再実行すると，同じ動画を重ねて追加するおそれがあります．

そのほかの番号と対処は [エラーガイド](./errors.md) を参照してください．

## 実機で確認した範囲

2026 年 12 月 7 日に，Windows と WSL2 の stdio で v1.3.0 開発ビルドの 14 本の Tool を列挙できました．
Windows の既存連携で親コメントと返信を取得し，非公開リストで同じ動画の収録分を選んで移動できました．
WSL2 は保管庫が施錠されていたため（`3203`），実際のコメントの取得には Windows を使いました．
MCP Inspector CLI では 20 件と 100 件のページで全文を取得でき，100 件のページには改行を含む本文もありました．
対話クライアントの画面に表示できる文字数の上限は未検証です．

2026 年 12 月 4 日に，Windows と WSL2 の v1.2.0 開発版で既存の読み書き権限を使って検証しました．
Windows の stdio で，同じ動画を複数回入れたリストから指定した収録分を外し，同名のリスト 2 件のうち指定した 1 件を削除しました．
YouTube はリスト削除に HTTP 204 を返し，再取得して残りのリストと動画を確認できました．
チャンネルのリストを API キーで一覧した場合は，公開リストだけが返りました．
12 月 5 日には，Windows の stdio で読み取り専用の連携を別に用意し，本人用の一覧を取得できました．
同じ連携でリストの編集・削除と収録項目の削除を試すと，いずれも `3233` が返り，YouTube への変更要求は各 0 回でした．

2026-12-01 に，WSL2 を停止した Windows と WSL2 上の Ubuntu の Codex から，v1.1.0 開発版を実機で確認しました．
それぞれの stdio と Streamable HTTP の全 4 通りで，7 本の Tool が表示され，Google 未連携で公開リストを 2 ページ取得できました．
Google 連携後は高評価動画 2 本を新しく作成した非公開リストに保存できました．
WSL2 が稼働中の Windows では，v1.0.0 の読み取り専用の認可から同じチャンネルで再連携し，開発版サーバーの起動中・再起動後ともに書き込み権限を確認しました．
WSL2 の検証には新規ログインを使いました．

公開リストの取得時，WSL2 では Node.js の既定設定を使いました．
検証した Windows のネットワークでは，既定の接続で `3009` が返り，IPv4 では同じ API キーで成功しました．
同じ症状の場合は，サーバーの環境変数 `NODE_OPTIONS` に `--dns-result-order=ipv4first` を設定し，IPv4 を優先して試せます．
