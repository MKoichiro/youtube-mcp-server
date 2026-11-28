import { execSync } from 'node:child_process'

import { describe, expect, it } from 'vitest'

import { caseTitle } from '#test/cases/helpers'
import { npmPackSuite } from '#test/cases/integration/config/npmPack'

describe('npm pack', () => {
  it(
    caseTitle(npmPackSuite.cases.includesUserGuides),
    () => {
      // Run the fixed command through the shell with npm.cmd on Windows and npm on WSL2.
      const output = execSync('npm pack --dry-run --ignore-scripts --offline --json', {
        cwd: new URL('../../../', import.meta.url),
        encoding: 'utf8',
        timeout: 30_000,
      })
      const [packed] = JSON.parse(output) as [{ files: { path: string }[] }]
      const paths = packed.files.map((file) => file.path)

      expect(paths).toEqual(
        expect.arrayContaining([
          'README.md',
          'README.ja.md',
          'docs/guides/tools.md',
          'docs/guides/errors.md',
          'docs/guides/connections.md',
          'docs/guides/ja/tools.md',
          'docs/guides/ja/errors.md',
          'docs/guides/ja/connections.md',
        ]),
      )
    },
    30_000,
  )
})
