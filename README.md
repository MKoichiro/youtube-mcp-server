# youtube-mcp-server

YouTube MCPサーバー用のTypeScript開発基盤です．
現在は空のプロジェクトで，YouTubeとの連携処理はまだありません．

## 環境

- Ubuntu on WSL2 / Bash
- Node.js 24系（具体的なバージョンはmise.toml）
- npm（Node.jsに同梱）

## 初回セットアップ

このフォルダーで次のコマンドを実行します．

```bash
mise trust
mise install
npm ci
npm run check
```

mise trustは設定を信頼済みにし，mise installは指定バージョンのツールを入れます．
npm ciはロックファイルどおりに依存を入れ，Gitフックも準備します．
npm run checkは型・lint・整形・テスト・ビルドの全体検査です．

## 開発コマンド

| コマンド             | 用途                                         |
| -------------------- | -------------------------------------------- |
| npm run dev          | TypeScriptを変更監視付きで実行．終了はCtrl+C |
| npm run typecheck    | JavaScriptを生成せず型チェック               |
| npm run lint         | ESLintの検査                                 |
| npm run lint:fix     | ESLintで自動修正できる問題を修正             |
| npm run format       | Prettierで整形                               |
| npm run format:check | 整形済みか確認                               |
| npm test             | テストを1回実行                              |
| npm run test:watch   | テストを変更監視付きで実行                   |
| npm run build        | 古いdistを削除し，実行用JavaScriptを生成     |
| npm start            | dist/index.jsを実行                          |
| npm run check        | 全体検査                                     |

空の段階では起動してもアプリからの出力がないのが正常です．
テスト未作成のため，一時的に--passWithNoTestsを指定しています．
最初のテストを作ったら，package.jsonのtestをvitest runへ変更してください．

## コミット

コミット直前に，ステージ済みファイルへESLintとPrettierを実行します．
mainへのpushとPull RequestではGitHub Actionsが全体を検査します．
.env，credentials/，tokens/には秘密情報を置けますが，Gitには追加しません．
実在する秘密情報をREADMEやソースに書かないでください．
