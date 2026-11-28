import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { caseRows, caseTitle } from '#test/cases/helpers'
import { caseCheckSuite } from '#test/cases/integration/cases/check'

// Request termination after 60 seconds to bound the wait for the child process.
const CASE_CHECK_PROCESS_TIMEOUT_MS = 60_000
// Allow 90 seconds for the test, including creating and removing the temporary project.
const CASE_CHECK_TEST_TIMEOUT_MS = 90_000

const cases = caseCheckSuite.cases
const root = fileURLToPath(new URL('../../../', import.meta.url))

/**
 * Run the actual script against a small separate project.
 * Reproduce registration failures independently without recursively collecting this repository's tests.
 *
 * @param source - Optional test source to collect. Pass `undefined` to simulate a missing test file.
 * @param args - Additional checker arguments. Defaults to an empty list.
 * @returns The child process status, output and any launch error.
 * @throws If creating or removing the temporary project fails.
 */
const runCheck = (source: string | undefined, args: readonly string[] = []) => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), 'test-case-check-'))
  try {
    // Copy the imports map so the script resolves the same references as in the repository.
    for (const file of [
      'package.json',
      'scripts/check-test-cases.ts',
      'scripts/test-cases/check.ts',
      'test/cases/helpers.ts',
      'test/cases/types.ts',
    ]) {
      const target = join(fixtureRoot, file)
      mkdirSync(dirname(target), { recursive: true })
      copyFileSync(join(root, file), target)
    }
    symlinkSync(join(root, 'node_modules'), join(fixtureRoot, 'node_modules'), 'junction')
    writeFileSync(
      join(fixtureRoot, 'vitest.config.mjs'),
      `export default {
        test: {
          include: ['test/sample.test.ts'],
          maxWorkers: 1,
          teardownTimeout: ${CASE_CHECK_PROCESS_TIMEOUT_MS},
          taskTitleValueFormatTruncate: Number.POSITIVE_INFINITY,
        },
      }`,
    )
    writeFileSync(
      join(fixtureRoot, 'test/cases/index.ts'),
      `export const testCases = ${JSON.stringify({
        unit: {
          fixture: {
            testFile: 'test/sample.test.ts',
            cases: {
              rows: {
                id: 'fixture.rows',
                title: 'registers each pattern',
                condition: 'Two patterns are defined.',
                expectedResult: 'Both patterns are registered.',
                patterns: {
                  first: { label: 'first pattern', condition: 'The first value is supplied.' },
                  second: { label: 'second pattern', condition: 'The second value is supplied.' },
                },
              },
              skipped: {
                id: 'fixture.skipped',
                title: 'registers a skipped test',
                condition: 'The test uses it.skip.',
                expectedResult: 'The skipped test is registered.',
              },
              todo: {
                id: 'fixture.todo',
                title: 'registers a pending test',
                condition: 'The test uses it.todo.',
                expectedResult: 'The pending test is registered.',
              },
            },
          },
        },
      })}`,
    )
    // Use undefined to simulate the absence of files to collect.
    if (source !== undefined) {
      writeFileSync(join(fixtureRoot, 'test/sample.test.ts'), source)
    }

    // Launch outside fixtureRoot to check that the script resolves targets relative to itself.
    return spawnSync(
      process.execPath,
      [
        '--conditions=development',
        '--import',
        'tsx',
        join(fixtureRoot, 'scripts/check-test-cases.ts'),
        ...args,
      ],
      {
        cwd: root,
        env: { ...process.env, NODE_OPTIONS: '' },
        encoding: 'utf8',
        timeout: 60_000,
      },
    )
  } finally {
    rmSync(fixtureRoot, { recursive: true, force: true })
  }
}

const fixtureImports = `
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from 'vitest'
import { caseRows, caseTitle } from './cases/helpers.ts'
import { testCases } from './cases/index.ts'
const cases = testCases.unit.fixture.cases
const unexpectedExecution = () => { throw new Error('Test callbacks must not run') }
`

const fixtureSource = `${fixtureImports}
beforeAll(unexpectedExecution)
afterAll(unexpectedExecution)
beforeEach(unexpectedExecution)
afterEach(unexpectedExecution)
describe('nested registrations', () => {
  it.each(caseRows(cases.rows, { first: 1, second: 2 }))('$name', unexpectedExecution)
  it.skip(caseTitle(cases.skipped), unexpectedExecution)
  it.todo(caseTitle(cases.todo))
})
`

describe('test case check command', () => {
  it(
    caseTitle(cases.collectsRegistrations),
    () => {
      const result = runCheck(fixtureSource)

      expect(result.error).toBeUndefined()
      expect(result.signal).toBeNull()
      expect(result.status, result.stderr).toBe(0)
      expect(result.stdout).toContain('Test case registrations match: 4 cases')
      expect(result.stderr).toBe('')
    },
    CASE_CHECK_TEST_TIMEOUT_MS,
  )

  it.each(
    caseRows(cases.collectionErrors, {
      module: {
        source: `${fixtureImports}\nthrow new Error('Fixture module failed')`,
        message: 'Fixture module failed',
      },
      suite: {
        source: `${fixtureImports}
describe('broken registration', () => { throw new Error('Fixture suite failed') })`,
        message: 'Fixture suite failed',
      },
      only: {
        source: `${fixtureSource}\nit.only(caseTitle(cases.skipped), unexpectedExecution)`,
        message: '.only',
      },
    }),
  )(
    '$name',
    ({ data: { source, message } }) => {
      const result = runCheck(source)

      expect(result.error).toBeUndefined()
      expect(result.signal).toBeNull()
      expect(result.status, result.stderr).toBe(1)
      expect(result.stderr).toContain('Failed to collect test cases')
      expect(result.stderr).toContain(message)
      // Avoid reporting missing registrations from an incomplete collection.
      expect(result.stderr).not.toContain('Test case registration check failed')
      expect(result.stdout).not.toContain('Test case registrations match')
    },
    CASE_CHECK_TEST_TIMEOUT_MS,
  )

  it(
    caseTitle(cases.missingRegistrations),
    () => {
      const result = runCheck(`${fixtureImports}
it.skip(caseTitle(cases.skipped), unexpectedExecution)
it.todo(caseTitle(cases.todo))
`)

      expect(result.error).toBeUndefined()
      expect(result.signal).toBeNull()
      expect(result.status, result.stderr).toBe(1)
      expect(result.stderr).toContain('Test case registration check failed')
      expect(result.stderr).toContain(
        'Missing registered test: fixture.rows.first (test/sample.test.ts)',
      )
      expect(result.stderr).toContain(
        'Missing registered test: fixture.rows.second (test/sample.test.ts)',
      )
      expect(result.stdout).not.toContain('Test case registrations match')
    },
    CASE_CHECK_TEST_TIMEOUT_MS,
  )

  it(
    caseTitle(cases.noRegistrations),
    () => {
      const result = runCheck(undefined)

      expect(result.error).toBeUndefined()
      expect(result.signal).toBeNull()
      expect(result.status, result.stderr).toBe(1)
      expect(result.stderr).toContain('No tests were collected')
      expect(result.stderr).not.toContain('Test case registration check failed')
      expect(result.stdout).not.toContain('Test case registrations match')
    },
    CASE_CHECK_TEST_TIMEOUT_MS,
  )

  it(
    caseTitle(cases.unsupportedArguments),
    () => {
      const result = runCheck(fixtureSource, ['unit'])

      expect(result.error).toBeUndefined()
      expect(result.signal).toBeNull()
      expect(result.status, result.stderr).toBe(1)
      expect(result.stderr).toContain('This command accepts no arguments')
      expect(result.stdout).not.toContain('Test case registrations match')
    },
    CASE_CHECK_TEST_TIMEOUT_MS,
  )
})
