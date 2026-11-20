import { describe, expect, it } from 'vitest'

import { selectYtDlpAsset } from '#src/ytDlp/binary/selectYtDlpAsset'
import { caseRows } from '#test/cases/helpers'
import { selectYtDlpAssetSuite } from '#test/cases/unit/ytDlp/binary/selectYtDlpAsset'

describe('selectYtDlpAsset', () => {
  it.each(
    caseRows(selectYtDlpAssetSuite.cases.environment, {
      linuxGlibcX64: ['linux', 'x64', 'glibc', 'yt-dlp_linux'],
      linuxGlibcArm64: ['linux', 'arm64', 'glibc', 'yt-dlp_linux_aarch64'],
      linuxMuslX64: ['linux', 'x64', 'musl', 'yt-dlp_musllinux'],
      linuxMuslArm64: ['linux', 'arm64', 'musl', 'yt-dlp_musllinux_aarch64'],
      windowsX64: ['win32', 'x64', undefined, 'yt-dlp.exe'],
      windowsArm64: ['win32', 'arm64', undefined, 'yt-dlp_arm64.exe'],
      macX64: ['darwin', 'x64', undefined, 'yt-dlp_macos'],
      macArm64: ['darwin', 'arm64', undefined, 'yt-dlp_macos'],
      linuxUnknown: ['linux', 'x64', undefined, undefined],
      linuxUnknownArm: ['linux', 'arm64', undefined, undefined],
      unsupportedCpu: ['win32', 'ia32', undefined, undefined],
      unsupportedPlatform: ['freebsd', 'x64', undefined, undefined],
    } as const),
  )('$name', ({ data: [platform, arch, cLibrary, expected] }) => {
    expect(selectYtDlpAsset(platform, arch, cLibrary)).toBe(expected)
  })
})
