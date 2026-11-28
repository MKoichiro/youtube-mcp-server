/*
 * Compare test case IDs and file paths with the tests registered by Vitest.
 *
 * Run with npm run test:cases:check.
 * Accepts no command-line arguments.
 * Exit with zero on a match or one on a collection error or mismatch.
 *
 * Evaluate imports, setup files and test registration. Leave test bodies and hooks unexecuted.
 * Include skipped and pending tests in the registration check.
 */

import { relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createVitest } from 'vitest/node'

import { listCases } from '#test/cases/helpers'
import { testCases } from '#test/cases/index'

import { type CaseRegistration, checkCaseRegistrations } from './test-cases/check.ts'

/**
 * Compare Vitest registrations with the case catalogs.
 *
 * @returns Resolves after checking registrations and closing Vitest.
 * @throws Rejects for invalid arguments, collection or shutdown failure, an empty suite or a catalog mismatch.
 */
const main = async (): Promise<void> => {
  // Report unexpected arguments as usage errors.
  if (process.argv.length > 2) {
    throw new Error('This command accepts no arguments. Usage: npm run test:cases:check')
  }

  const root = fileURLToPath(new URL('../', import.meta.url))

  /**
   * Normalize paths consistently across working directories and operating systems.
   *
   * @param file - Absolute or repository-relative test module path.
   * @returns The repository-relative path with forward slashes.
   */
  const relativePath = (file: string): string =>
    relative(root, resolve(root, file)).split(sep).join('/')

  // 1. Collect case definitions.
  // Expand unit, integration and end-to-end definitions into individual pattern rows.
  const definitions = Object.values(testCases).flatMap((catalog) =>
    listCases(catalog).map(({ id, testFile }) => ({
      id,
      testFile: relativePath(testFile),
    })),
  )

  // 2. Collect the tests registered by Vitest.
  // Create a Vitest instance to control collection.
  // Use the project's include and exclude rules to match a normal test run.
  const vitest = await createVitest({
    root,
    config: resolve(root, 'vitest.config.mjs'),
    // Disable watch mode.
    watch: false,
    // Reject it.only and describe.only.
    allowOnly: false,
  })

  try {
    // Collect the registered tests.
    // Execute registration with staticParse disabled so Vitest can expand the rows from caseRows.
    // Evaluate imports, describe blocks and setup files. Leave test bodies and lifecycle hooks unexecuted.
    const { testModules, unhandledErrors } = await vitest.collect(undefined, {
      staticParse: false,
    })

    const collectionErrors: unknown[] = [...unhandledErrors]
    const registrations: CaseRegistration[] = []

    for (const testModule of testModules) {
      // Collect module load errors for each file.
      collectionErrors.push(...testModule.errors())

      // Catch registration failures inside describe blocks.
      for (const suite of testModule.children.allSuites()) {
        collectionErrors.push(...suite.errors())
      }

      // Inspect each test case.
      // Include nested tests, parameterized rows, skipped tests and pending tests.
      for (const testCase of testModule.children.allTests()) {
        const result = testCase.result()

        // Collect errors attached to individual tests, including focused tests when allowOnly is false.
        if (result.state === 'failed') {
          collectionErrors.push(...result.errors)
        }

        // Record the registered test's name and location.
        registrations.push({
          // Read the name passed to it so the check can extract its ID.
          name: testCase.name,
          testFile: relativePath(testModule.moduleId),
        })
      }
    }

    // Report errors encountered during collection.
    if (collectionErrors.length > 0) {
      throw new AggregateError(collectionErrors, 'Failed to collect test cases')
    }
    // Report an empty test suite.
    if (registrations.length === 0) {
      throw new Error('No tests were collected')
    }

    // 3. Compare case definitions with registered tests.
    // Check both collections for duplicate IDs.
    const problems = checkCaseRegistrations(definitions, registrations)
    if (problems.length > 0) {
      throw new Error(`Test case registration check failed:\n${problems.join('\n')}`)
    }

    console.log(`Test case registrations match: ${registrations.length} cases`)
  } finally {
    // Release workers and other resources even if collection fails.
    await vitest.close()
  }
}

try {
  await main()
} catch (error) {
  console.error(error)
  process.exitCode = 1
}
