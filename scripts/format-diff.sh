#!/usr/bin/env bash
# npm run format:diff prints differences from Prettier's output without editing files.
format_ignore=(--ignore-path .prettierignore --ignore-path .git/info/exclude)
format_files=$(prettier . --list-different "${format_ignore[@]}")
format_status=$?

# Prettier exits with status 1 when it finds formatting differences.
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

  # Treat diff status 1 as a difference and fail only for execution errors.
  if (( format_status[0] != 0 || format_status[1] > 1 )); then
    exit 2
  fi
done <<< "$format_files"
