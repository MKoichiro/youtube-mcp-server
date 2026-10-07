# youtube-mcp-server

YouTube MCP サーバー用の TypeScript 開発基盤です．
現在は空のプロジェクトで，YouTube との連携処理はまだありません．

## 環境

- Ubuntu on WSL2 / Bash
- Node.js 24 系（具体的なバージョンは mise.toml）
- npm（Node.js に同梱）

## 初回セットアップ

このフォルダーで次のコマンドを実行します．

```bash
mise trust
mise install
npm ci
npm run check
```

mise trust は設定を信頼済みにし，mise install は指定バージョンのツールを入れます．
npm ci はロックファイルどおりに依存を入れ，Git フックも準備します．
npm run check は型・lint・整形・テスト・ビルドの全体検査です．

## 開発コマンド

| コマンド             | 用途                                           |
| -------------------- | ---------------------------------------------- |
| npm run dev          | TypeScript を変更監視付きで実行．終了は Ctrl+C |
| npm run typecheck    | JavaScript を生成せず型チェック                |
| npm run lint         | ESLint の検査                                  |
| npm run lint:fix     | ESLint で自動修正できる問題を修正              |
| npm run format       | Prettier で整形                                |
| npm run format:check | 整形済みか確認                                 |
| npm run format:diff  | 整形前に整形前後の diff を確認                 |
| npm test             | テストを 1 回実行                              |
| npm run test:watch   | テストを変更監視付きで実行                     |
| npm run build        | 古い dist を削除し，実行用 JavaScript を生成   |
| npm start            | dist/index.js を実行                           |
| npm run check        | 全体検査                                       |

空の段階では起動してもアプリからの出力がないのが正常です．
テスト未作成のため，一時的に --passWithNoTests を指定しています．
最初のテストを作ったら，package.json の test を vitest run へ変更してください．

## コミット

コミット直前に，ステージ済みファイルへ ESLint と Prettier を実行します．
main への push と Pull Request では GitHub Actions が全体を検査します．
.env，credentials/，tokens/ には秘密情報を置けますが，Git には追加しません．
実在する秘密情報を README やソースに書かないでください．
