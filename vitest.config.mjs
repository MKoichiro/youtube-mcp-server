import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Resolve package imports to TypeScript sources for tests running in Node.js.
  // Start the end-to-end server child process without the development condition.
  ssr: {
    resolve: {
      conditions: ['node', 'development'],
    },
  },
  test: {
    // Limit concurrent workers to reduce resource contention during test runs.
    maxWorkers: 2,
    // Exclude copies of tests in generated documentation and other output directories.
    include: ['test/**/*.test.ts'],
    // Preserve the full stable ID and description supplied to it.each via $name in test results.
    // Truncation would prevent matching test results to their category definitions by ID.
    taskTitleValueFormatTruncate: Number.POSITIVE_INFINITY,
  },
})
