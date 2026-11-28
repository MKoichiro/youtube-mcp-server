import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { listCases } from '#test/cases/helpers'
import { testCases } from '#test/cases/index'

import { renderCaseTables } from './test-cases/render.ts'

// CLI entry point. Tests exercise the formatter through the side-effect-free render module.
// Read only the case definitions. This command can run independently of Vitest and the MCP server.
try {
  // Export every category in both formats and reject unexpected arguments.
  if (process.argv.length > 2) {
    throw new Error('This command accepts no arguments. Usage: npm run test:cases:export')
  }

  // Resolve the output relative to this script so it always stays inside the repository.
  const outputDirectory = new URL('../.cache/test-cases/en/', import.meta.url)
  const tables = Object.entries(testCases).map(([category, catalog]) => {
    const rows = listCases(catalog)
    return { category, count: rows.length, ...renderCaseTables(rows) }
  })

  await mkdir(outputDirectory, { recursive: true })
  for (const { category, count, markdown, csv } of tables) {
    // Replace the named outputs and preserve other files and translations in the destination.
    await writeFile(new URL(`${category}.md`, outputDirectory), markdown, 'utf8')
    await writeFile(new URL(`${category}.csv`, outputDirectory), csv, 'utf8')
    console.log(`${category}: ${count} cases -> ${category}.md, ${category}.csv`)
  }
  console.log(`Output: ${fileURLToPath(outputDirectory)}`)
} catch (error) {
  // Propagate write failures to the shell and npm.
  // After a partial write, fix the cause and rerun the command to regenerate the outputs.
  console.error(
    'Failed to export test cases:',
    error instanceof Error ? error.message : String(error),
  )
  process.exitCode = 1
}
