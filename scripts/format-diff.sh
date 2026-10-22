#!/usr/bin/env bash
# npm run format:diff から実行し，整形後との差分だけを表示する．ファイルは変更しない．
format_ignore=(--ignore-path .prettierignore --ignore-path .git/info/exclude)
format_files=$(prettier . --list-different "${format_ignore[@]}")
format_status=$?

# Prettier の終了コード 1 は，整形差分のあるファイルが見つかったことを表す．
if (( format_status > 1 )); then
  exit "$format_status"
fi

while IFS= read -r format_file; do
  [[ -z "$format_file" ]] && continue

  prettier "${format_ignore[@]}" -- "$format_file" |
    diff -u --color=auto \
      --label "$format_file (before)" \
      --label "$format_file (after)" \
      -- "$format_file" -
  format_status=("${PIPESTATUS[@]}")

  # diff の終了コード 1 は通常の差分として扱い，実行エラーだけを失敗にする．
  if (( format_status[0] != 0 || format_status[1] > 1 )); then
    exit 2
  fi
done <<< "$format_files"
