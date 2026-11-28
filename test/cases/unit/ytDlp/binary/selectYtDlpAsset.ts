import type { CaseSuite } from '#test/cases/types'

/** Cover distribution artifact selection. */
export const selectYtDlpAssetSuite = {
  testFile: 'test/unit/ytDlp/binary/selectYtDlpAsset.test.ts',
  cases: {
    environment: {
      id: 'unit.selectYtDlpAsset.environment',
      title: 'selects a standalone asset when the environment is supported',
      condition: 'The platform, architecture and available C library information are supplied.',
      expectedResult: 'Returns the asset name for the target platform.',
      patterns: {
        linuxGlibcX64: {
          label: 'Linux x64 with glibc',
          condition: 'The target is Linux x64 with glibc.',
          expectedResult: 'Returns yt-dlp_linux.',
        },
        linuxGlibcArm64: {
          label: 'Linux ARM64 with glibc',
          condition: 'The target is Linux ARM64 with glibc.',
          expectedResult: 'Returns yt-dlp_linux_aarch64.',
        },
        linuxMuslX64: {
          label: 'Linux x64 with musl',
          condition: 'The target is Linux x64 with musl.',
          expectedResult: 'Returns yt-dlp_musllinux.',
        },
        linuxMuslArm64: {
          label: 'Linux ARM64 with musl',
          condition: 'The target is Linux ARM64 with musl.',
          expectedResult: 'Returns yt-dlp_musllinux_aarch64.',
        },
        windowsX64: {
          label: 'Windows x64',
          condition: 'The target is Windows x64.',
          expectedResult: 'Returns yt-dlp.exe.',
        },
        windowsArm64: {
          label: 'Windows ARM64',
          condition: 'The target is Windows ARM64.',
          expectedResult: 'Returns yt-dlp_arm64.exe.',
        },
        macX64: {
          label: 'macOS x64',
          condition: 'The target is macOS x64.',
          expectedResult: 'Returns yt-dlp_macos.',
        },
        macArm64: {
          label: 'macOS ARM64',
          condition: 'The target is macOS ARM64.',
          expectedResult: 'Returns yt-dlp_macos.',
        },
        linuxUnknown: {
          label: 'Linux x64 with an unknown C library',
          condition: 'The target is Linux x64 with an unknown C library.',
          expectedResult: 'Returns undefined.',
        },
        linuxUnknownArm: {
          label: 'Linux ARM64 with an unknown C library',
          condition: 'The target is Linux ARM64 with an unknown C library.',
          expectedResult: 'Returns undefined.',
        },
        unsupportedCpu: {
          label: 'Windows with a 32-bit x86 CPU',
          condition: 'The target is Windows with a 32-bit x86 CPU.',
          expectedResult: 'Returns undefined.',
        },
        unsupportedPlatform: {
          label: 'FreeBSD x64',
          condition: 'The target is FreeBSD x64.',
          expectedResult: 'Returns undefined.',
        },
      },
    },
  },
} as const satisfies CaseSuite
