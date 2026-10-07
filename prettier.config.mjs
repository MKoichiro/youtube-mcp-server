// JSON 形式と違い，JavaScript 形式なら設定の説明コメントを残せる．
// .mjs は，この設定ファイルを ES Modules として読み込むことを明示する．
export default {
  // 文末にセミコロンを付けない．
  semi: false,
  // JavaScript / TypeScript の文字列を，基本的にシングルクォートにする．
  // JSON では仕様どおりダブルクォートになる．
  singleQuote: true,
  // 複数行の配列・オブジェクト・引数などに，許される範囲で末尾カンマを付ける．
  trailingComma: 'all',
  // インデント1段を半角スペース 2 個にする．
  tabWidth: 2,
  // インデントにタブ文字を使わない．
  useTabs: false,
  // 折り返し位置の目安．すべての行を厳密に 100 文字以下にする設定ではない．
  printWidth: 100,
  // 改行コードを Linux で一般的なLFに揃える．
  endOfLine: 'lf',
  // VS Code と TypeScript の設定ファイルを JSONC として整形する．
  overrides: [
    {
      files: ['.vscode/*.json', 'tsconfig*.json'],
      options: {
        parser: 'jsonc',
      },
    },
  ],
}
