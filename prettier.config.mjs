// JSON形式と違い，JavaScript形式なら設定の説明コメントを残せる．
// .mjsは，この設定ファイルをES Modulesとして読み込むことを明示する．
export default {
  // 文末にセミコロンを付ける．
  semi: true,
  // JavaScript / TypeScriptの文字列を，基本的にシングルクォートにする．
  // JSONでは仕様どおりダブルクォートになる．
  singleQuote: true,
  // 複数行の配列・オブジェクト・引数などに，許される範囲で末尾カンマを付ける．
  trailingComma: 'all',
  // インデント1段を半角スペース2個にする．
  tabWidth: 2,
  // インデントにタブ文字を使わない．
  useTabs: false,
  // 折り返し位置の目安．すべての行を厳密に100文字以下にする設定ではない．
  printWidth: 100,
  // 改行コードをLinuxで一般的なLFに揃える．
  endOfLine: 'lf',
};
