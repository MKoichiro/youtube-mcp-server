// --files の後ろへ変更ファイルを渡し，共有設定で絞り込む．除外後の対象 0 件は許可する．
const spellcheck = 'npm run spellcheck -- --no-must-find-files --files'

export default {
  // パスにスラッシュを含まないパターンは，サブフォルダーの同種ファイルにも一致する．
  '*.{ts,js,mjs,cjs}': [
    // 自動修正できる lint の問題を直す．警告も 0 件を合格条件にする．
    'eslint --fix --max-warnings=0',
    // 上の処理が成功したら，同じファイルを Prettier で整形する．
    'prettier --write',
    // 修正・整形が終わった内容を綴り検査する．
    spellcheck,
  ],
  // 設定ファイル・README・CI 設定も整形する．
  // 上のパターンと重ならないため，同じファイルへ同時に書き込まない．
  '*.{json,jsonc,md,yml,yaml}': ['prettier --write', spellcheck],
  // 整形対象に含まれない設定・フックは，綴りだけを検査する．
  '*.{toml,sh}': spellcheck,
  '.husky/pre-commit': spellcheck,
  // 型チェック・全テスト・文書生成は npm run check で全体を検査する．
}
