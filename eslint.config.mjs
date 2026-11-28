// ESLint's recommended JavaScript rules.
import js from '@eslint/js'
// Helpers for composing flat configurations and global ignores.
import { defineConfig, globalIgnores } from 'eslint/config'
// Disable formatting rules that conflict with Prettier.
import eslintConfigPrettier from 'eslint-config-prettier/flat'
// Check and fix import groups and ordering.
import simpleImportSort from 'eslint-plugin-simple-import-sort'
// Check documentation comments for valid TSDoc syntax.
import tsdoc from 'eslint-plugin-tsdoc'
// Globals provided by Node.js, including process and Buffer.
import globals from 'globals'
// Parse TypeScript and enable rules that use type information.
import tseslint from 'typescript-eslint'

const parentImportRestriction = {
  regex: '^\\.\\./',
  message: 'Use #src, #lib, #test, or #scripts instead of parent-relative imports.',
}
const mockCall =
  'CallExpression[callee.object.name=/^(vi|vitest)$/][callee.property.name=/^(mock|doMock|unmock|doUnmock|importActual|importMock)$/]'

/**
 * Apply the same restricted paths and messages to static and dynamic references.
 *
 * @param restrictions - Disallowed path patterns and the diagnostic message for each.
 * @returns Rules for static imports and selectors for matching dynamic references.
 */
const createImportRestrictionRules = (restrictions) => ({
  // Check static imports, type-only imports and re-exports.
  'no-restricted-imports': ['error', { patterns: restrictions }],
  // Check dynamic imports, import types and Vitest mocks.
  'no-restricted-syntax': [
    'error',
    ...restrictions.flatMap(({ regex, message }) => {
      // Represent slashes with Unicode escapes inside selector regular expressions.
      const specifier = `/${regex.replaceAll('/', '\\u002F')}/`
      return [
        `ImportExpression[source.value=${specifier}]`,
        `ImportExpression[source.type="TemplateLiteral"][source.quasis.0.value.cooked=${specifier}]`,
        `TSImportType[source.value=${specifier}]`,
        `${mockCall}[arguments.0.value=${specifier}]`,
        `${mockCall}[arguments.0.type="TemplateLiteral"][arguments.0.quasis.0.value.cooked=${specifier}]`,
      ].map((selector) => ({ selector, message }))
    }),
  ],
})

export default defineConfig(
  // Exclude generated output and internal Git hook files.
  // ESLint already ignores node_modules and .git.
  globalIgnores(['dist/**', 'docs/api/**', 'coverage/**', '.vitest/**', '.husky/**']),
  {
    // Check JavaScript configuration files, including this file and the Prettier configuration.
    files: ['**/*.{js,mjs,cjs}'],
    extends: [js.configs.recommended],
    languageOptions: {
      // Recognize Node.js globals when checking for undefined names.
      globals: globals.node,
    },
  },
  {
    // Check TypeScript files in the library, application, tests and development scripts.
    files: ['lib/**/*.ts', 'src/**/*.ts', 'test/**/*.ts', 'scripts/**/*.ts'],
    extends: [
      js.configs.recommended,
      // Enable type-aware rules, including detection of unhandled promises.
      tseslint.configs.recommendedTypeChecked,
    ],
    plugins: {
      tsdoc,
    },
    rules: {
      // Report invalid TSDoc syntax as an error.
      'tsdoc/syntax': 'error',
    },
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        // Read type information from the tsconfig.json associated with each file.
        projectService: true,
        // Resolve paths relative to this configuration regardless of the working directory.
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  // Disable formatting rules in shared presets that conflict with Prettier.
  // The npm scripts run Prettier separately.
  eslintConfigPrettier,
  {
    // Apply shared rules to the JavaScript and TypeScript files selected above.
    files: ['**/*.{js,mjs,cjs}', 'lib/**/*.ts', 'src/**/*.ts', 'test/**/*.ts', 'scripts/**/*.ts'],
    plugins: {
      'simple-import-sort': simpleImportSort,
    },
    rules: {
      // Sort import groups in their default order. Prettier handles whitespace and line breaks.
      'simple-import-sort/imports': 'error',
      ...createImportRestrictionRules([parentImportRestriction]),
      // Restore the compatible "all" option after eslintConfigPrettier disables the rule.
      // Require braces around conditional and loop bodies. Ternary expressions are unaffected.
      curly: ['error', 'all'],
    },
  },
  {
    // Keep the shared library independent of application, test and development code.
    files: ['lib/**/*.ts'],
    rules: createImportRestrictionRules([
      parentImportRestriction,
      {
        regex: '^#(?:src|test|scripts)/',
        message: 'lib must not depend on src, test, or scripts.',
      },
    ]),
  },
  {
    // Keep the application independent of tests and development scripts.
    files: ['src/**/*.ts'],
    rules: createImportRestrictionRules([
      parentImportRestriction,
      {
        regex: '^#(?:test|scripts)/',
        message: 'src must not depend on test or scripts.',
      },
    ]),
  },
)
