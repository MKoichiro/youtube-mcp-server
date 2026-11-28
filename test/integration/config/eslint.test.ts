import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { ESLint } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

import { caseRows } from '#test/cases/helpers'
import { eslintSuite } from '#test/cases/integration/config/eslint'

const cases = eslintSuite.cases
const root = fileURLToPath(new URL('../../../', import.meta.url))
const eslint = new ESLint({
  cwd: root,
  overrideConfigFile: join(root, 'eslint.config.mjs'),
  // Test syntax and import rules on virtual files outside the type-checked project.
  overrideConfig: {
    languageOptions: { parserOptions: { project: false, projectService: false } },
  },
  ruleFilter: ({ ruleId }) =>
    ruleId === 'no-restricted-imports' || ruleId === 'no-restricted-syntax',
})

/**
 * Lint an import example under the rules for a specific file path.
 *
 * @param filePath - Path used to choose the ESLint configuration.
 * @param source - TypeScript code to lint.
 * @returns The rule ID, line and severity for each reported diagnostic.
 * @throws If linting fails or does not return one result without fatal errors.
 */
const lintReferences = async (filePath: string, source: string) => {
  const results = await eslint.lintText(source, { filePath })
  expect(results).toHaveLength(1)
  const [result] = results
  if (result === undefined) {
    throw new Error('ESLint returned no result')
  }
  // Distinguish expected rule violations from syntax errors and ignored-file warnings.
  expect(result.fatalErrorCount).toBe(0)
  return result.messages.map(({ ruleId, line, severity }) => ({ ruleId, line, severity }))
}

const staticRule = 'no-restricted-imports'
const syntaxRule = 'no-restricted-syntax'

describe('ESLint import restrictions', () => {
  // Load the shared configuration and plugins before timing individual cases.
  beforeAll(async () => {
    await eslint.calculateConfigForFile('lib/example.ts')
  }, 20_000)

  it.each(
    caseRows(cases.forbiddenDirections, {
      libraryToSource: { filePath: 'lib/example.ts', specifier: '#src/example' },
      libraryToTest: { filePath: 'lib/example.ts', specifier: '#test/example' },
      libraryToScripts: { filePath: 'lib/example.ts', specifier: '#scripts/example' },
      sourceToTest: { filePath: 'src/example.ts', specifier: '#test/example' },
      sourceToScripts: { filePath: 'src/example.ts', specifier: '#scripts/example' },
    }),
  )('$name', async ({ data: { filePath, specifier } }) => {
    expect(await lintReferences(filePath, `import '${specifier}'`)).toEqual([
      { ruleId: staticRule, line: 1, severity: 2 },
    ])
  })

  it.each(
    caseRows(cases.allowedDirections, {
      library: { filePath: 'lib/example.ts', specifiers: ['#lib/example'] },
      source: { filePath: 'src/example.ts', specifiers: ['#lib/example', '#src/example'] },
      test: {
        filePath: 'test/example.ts',
        specifiers: ['#lib/example', '#src/example', '#test/example', '#scripts/example'],
      },
      scripts: {
        filePath: 'scripts/example.ts',
        specifiers: ['#lib/example', '#src/example', '#test/example', '#scripts/example'],
      },
      relative: { filePath: 'lib/example.ts', specifiers: ['./sibling.ts', './child/example.ts'] },
      external: { filePath: 'lib/example.ts', specifiers: ['node:path', 'zod'] },
    }),
  )('$name', async ({ data: { filePath, specifiers } }) => {
    const source = specifiers.map((specifier) => `import '${specifier}'`).join('\n')
    expect(await lintReferences(filePath, source)).toEqual([])
  })

  it.each(
    caseRows(cases.parentImports, {
      library: 'lib/example.ts',
      source: 'src/example.ts',
      test: 'test/example.ts',
      scripts: 'scripts/example.ts',
      config: 'example.config.mjs',
    }),
  )('$name', async ({ data: filePath }) => {
    expect(await lintReferences(filePath, "import '../example.ts'")).toEqual([
      { ruleId: staticRule, line: 1, severity: 2 },
    ])
  })

  it.each(
    caseRows(cases.referenceSyntax, {
      namedImport: {
        source: (prefix: string) => `import { value } from '${prefix}example'`,
        ruleId: staticRule,
      },
      typeImport: {
        source: (prefix: string) => `import type { Value } from '${prefix}example'`,
        ruleId: staticRule,
      },
      namedExport: {
        source: (prefix: string) => `export { value } from '${prefix}example'`,
        ruleId: staticRule,
      },
      allExport: {
        source: (prefix: string) => `export * from '${prefix}example'`,
        ruleId: staticRule,
      },
      typeExport: {
        source: (prefix: string) => `export type { Value } from '${prefix}example'`,
        ruleId: staticRule,
      },
      importType: {
        source: (prefix: string) => `type Value = import('${prefix}example').Value`,
        ruleId: syntaxRule,
      },
      dynamicImport: {
        source: (prefix: string) => `await import('${prefix}example')`,
        ruleId: syntaxRule,
      },
      dynamicTemplate: {
        source: (prefix: string) => `await import(\`${prefix}example\`)`,
        ruleId: syntaxRule,
      },
      interpolatedImport: {
        source: (prefix: string) => `await import(\`${prefix}\${name}\`)`,
        ruleId: syntaxRule,
      },
      mockMethods: {
        source: (prefix: string) =>
          ['vi', 'vitest']
            .flatMap((object) =>
              ['mock', 'doMock', 'unmock', 'doUnmock', 'importActual', 'importMock'].map(
                (method) => `${object}.${method}('${prefix}example')`,
              ),
            )
            .join('\n'),
        ruleId: syntaxRule,
      },
      mockTemplate: {
        source: (prefix: string) => `vi.mock(\`${prefix}example\`)`,
        ruleId: syntaxRule,
      },
      interpolatedMock: {
        source: (prefix: string) => `vitest.mock(\`${prefix}\${name}\`)`,
        ruleId: syntaxRule,
      },
    }),
  )('$name', async ({ data: { source, ruleId } }) => {
    for (const { filePath, prefix } of [
      { filePath: 'lib/example.ts', prefix: '#src/' },
      { filePath: 'src/example.ts', prefix: '#test/' },
      { filePath: 'test/example.ts', prefix: '../' },
    ]) {
      const code = source(prefix)
      expect(await lintReferences(filePath, code), `${filePath}: ${code}`).toEqual(
        code.split('\n').map((_, index) => ({ ruleId, line: index + 1, severity: 2 })),
      )
    }
    for (const filePath of ['lib/example.ts', 'src/example.ts']) {
      expect(await lintReferences(filePath, source('#lib/'))).toEqual([])
    }
  })
})
