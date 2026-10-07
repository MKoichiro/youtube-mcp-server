export default {
  // パスにスラッシュを含まないパターンは，サブフォルダーの同種ファイルにも一致する．
  '*.{ts,js,mjs,cjs}': [
    // 自動修正できる lint の問題を直す．警告も 0 件を合格条件にする．
    'eslint --fix --max-warnings=0',
    // 上の処理が成功したら，同じファイルを Prettier で整形する．
    'prettier --write',
  ],
  // 設定ファイル・README・CI 設定も整形する．
  // 上のパターンと重ならないため，同じファイルへ同時に書き込まない．
  '*.{json,jsonc,md,yml,yaml}': ['prettier --write'],
  // 型チェックはファイル間の依存を含むため，ここでは個別ファイルに実行しない．
  // npm run typecheck / npm run check でプロジェクト全体を検査する．
}
