import type { CaseSuite } from '#test/cases/types'

/** Conditions and expected results for the corresponding tests. */
export const ytDlpReleaseSuite = {
  testFile: 'test/unit/ytDlp/binary/release.test.ts',
  cases: {
    pinnedAsset: {
      id: 'unit.ytDlpRelease.pinnedAsset',
      title: 'returns the official release URL and checksum for the requested asset',
      condition: 'The requested asset belongs to the pinned release.',
      expectedResult: 'The URL and SHA256 match that asset in the release.',
      patterns: {
        linux: { label: 'Linux x64', condition: 'The Linux x64 asset is requested.' },
        windowsArm: { label: 'Windows ARM64', condition: 'The Windows ARM64 asset is requested.' },
      },
    },
  },
} as const satisfies CaseSuite
