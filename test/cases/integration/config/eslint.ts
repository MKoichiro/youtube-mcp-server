import type { CaseSuite } from '#test/cases/types'

/** Describe the dependency directions and reference syntax enforced by the ESLint configuration. */
export const eslintSuite = {
  testFile: 'test/integration/config/eslint.test.ts',
  cases: {
    forbiddenDirections: {
      id: 'integration.eslint.forbiddenDirections',
      title: 'rejects dependencies across a forbidden directory boundary',
      condition: 'A virtual TypeScript file imports a module through a project alias.',
      expectedResult: 'ESLint reports one no-restricted-imports error.',
      patterns: {
        libraryToSource: { label: 'lib to src', condition: 'A lib file imports #src.' },
        libraryToTest: { label: 'lib to test', condition: 'A lib file imports #test.' },
        libraryToScripts: { label: 'lib to scripts', condition: 'A lib file imports #scripts.' },
        sourceToTest: { label: 'src to test', condition: 'A src file imports #test.' },
        sourceToScripts: { label: 'src to scripts', condition: 'A src file imports #scripts.' },
      },
    },
    allowedDirections: {
      id: 'integration.eslint.allowedDirections',
      title: 'allows dependencies within the directory boundaries',
      condition: 'A virtual file imports modules through supported references.',
      expectedResult: 'ESLint reports no import restriction or parsing errors.',
      patterns: {
        library: { label: 'library aliases', condition: 'A lib file imports #lib.' },
        source: { label: 'application aliases', condition: 'A src file imports #lib and #src.' },
        test: { label: 'test aliases', condition: 'A test file imports all four project aliases.' },
        scripts: {
          label: 'script aliases',
          condition: 'A script file imports all four project aliases.',
        },
        relative: {
          label: 'local relative references',
          condition: 'A lib file imports sibling and child modules through ./ references.',
        },
        external: {
          label: 'external references',
          condition: 'A lib file imports a Node.js module and an external package.',
        },
      },
    },
    parentImports: {
      id: 'integration.eslint.parentImports',
      title: 'preserves the parent-relative import restriction',
      condition: 'A virtual file imports a module through a ../ reference.',
      expectedResult: 'ESLint reports one no-restricted-imports error.',
      patterns: {
        library: { label: 'library file', condition: 'The file is under lib.' },
        source: { label: 'application file', condition: 'The file is under src.' },
        test: { label: 'test file', condition: 'The file is under test.' },
        scripts: { label: 'script file', condition: 'The file is under scripts.' },
        config: { label: 'configuration file', condition: 'The file is a root JavaScript config.' },
      },
    },
    referenceSyntax: {
      id: 'integration.eslint.referenceSyntax',
      title: 'applies restrictions consistently across module reference syntax',
      condition:
        'Virtual lib and src files reference forbidden aliases, a test file uses ../, and lib and src files reference #lib.',
      expectedResult:
        'ESLint reports an error on every forbidden reference and no errors on allowed references, without parsing failures.',
      patterns: {
        namedImport: { label: 'named import', condition: 'The file imports a named value.' },
        typeImport: { label: 'type import', condition: 'The file imports a type.' },
        namedExport: { label: 'named export', condition: 'The file re-exports a named value.' },
        allExport: { label: 'export all', condition: 'The file re-exports all values.' },
        typeExport: { label: 'type export', condition: 'The file re-exports a type.' },
        importType: {
          label: 'import type expression',
          condition: 'A type uses an import expression.',
        },
        dynamicImport: {
          label: 'dynamic import',
          condition: 'The file dynamically imports a string.',
        },
        dynamicTemplate: {
          label: 'dynamic template import',
          condition: 'The file dynamically imports a template string.',
        },
        interpolatedImport: {
          label: 'interpolated import',
          condition:
            'A dynamic import template starts with the module prefix before interpolation.',
        },
        mockMethods: {
          label: 'Vitest module methods',
          condition: 'Each supported module mock method is called through vi and vitest.',
        },
        mockTemplate: {
          label: 'template mock reference',
          condition: 'A vi.mock call references a template string.',
        },
        interpolatedMock: {
          label: 'interpolated mock reference',
          condition: 'A vitest.mock template starts with the module prefix before interpolation.',
        },
      },
    },
  },
} as const satisfies CaseSuite
