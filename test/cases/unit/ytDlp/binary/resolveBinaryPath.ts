import type { CaseSuite } from '#test/cases/types'

/** Conditions and expected results for the corresponding tests. */
export const resolveBinaryPathSuite = {
  testFile: 'test/unit/ytDlp/binary/resolveBinaryPath.test.ts',
  cases: {
    cachePath: {
      id: 'unit.resolveBinaryPath.cachePath',
      title: 'resolves a versioned binary path for the given environment',
      condition: 'A release and explicit platform environment are supplied.',
      expectedResult: 'Uses the absolute platform cache directory, release version and asset name.',
      patterns: {
        linuxDefault: { label: 'Linux default', condition: 'No cache variable is set.' },
        linuxOverride: {
          label: 'Linux override',
          condition: 'An absolute XDG cache directory overrides the default.',
        },
        linuxRelative: {
          label: 'relative Linux override',
          condition: 'The relative XDG path must be ignored.',
        },
        macDefault: {
          label: 'macOS default',
          condition: 'Linux and Windows cache variables do not apply on macOS.',
        },
        windowsDefault: {
          label: 'Windows default',
          condition: 'No local application data directory is set.',
        },
        windowsOverride: {
          label: 'Windows drive path',
          condition: 'An absolute local application data path overrides the home directory.',
        },
        windowsUnc: {
          label: 'Windows UNC path',
          condition: 'A cache directory on a named network share is absolute.',
        },
        windowsRooted: {
          label: 'Windows path without a drive',
          condition: 'The override starts with a separator but has no drive or share.',
        },
        invalidHome: {
          label: 'invalid home',
          condition: 'No absolute home or cache directory is available.',
          expectedResult: 'Returns undefined.',
        },
        unsupported: {
          label: 'unsupported platform',
          condition: 'The platform is outside the supported set.',
          expectedResult: 'Returns undefined.',
        },
      },
    },
  },
} as const satisfies CaseSuite
