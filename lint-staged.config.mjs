// Pass changed files after --files and apply the shared filters. An empty selection is valid.
const spellcheck = 'npm run spellcheck -- --no-must-find-files --files'

export default {
  // Patterns without a slash also match files in subdirectories.
  '*.{ts,js,mjs,cjs}': [
    // Fix lint violations where possible and require zero warnings.
    'eslint --fix --max-warnings=0',
    // Format the same files with Prettier after linting succeeds.
    'prettier --write',
    // Check spelling after lint fixes and formatting.
    spellcheck,
  ],
  // Also format configuration files, the README and CI workflows.
  // Disjoint patterns prevent concurrent writes to the same file.
  '*.{json,jsonc,md,yml,yaml}': ['prettier --write', spellcheck],
  // Run only the spelling check on configuration and hook files outside the formatter's scope.
  '*.{toml,sh}': spellcheck,
  '.husky/pre-commit': spellcheck,
  // npm run check checks types, runs the full test suite and generates documentation.
}
