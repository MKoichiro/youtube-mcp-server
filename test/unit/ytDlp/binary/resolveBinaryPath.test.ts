import { describe, expect, it } from 'vitest'

import { getYtDlpRelease } from '#src/ytDlp/binary/release'
import { resolveBinaryPath } from '#src/ytDlp/binary/resolveBinaryPath'
import { caseRows } from '#test/cases/helpers'
import { resolveBinaryPathSuite } from '#test/cases/unit/ytDlp/binary/resolveBinaryPath'

describe('resolveBinaryPath', () => {
  it.each(
    caseRows(resolveBinaryPathSuite.cases.cachePath, {
      linuxDefault: {
        environment: { platform: 'linux', homeDirectory: '/home/test', env: {} },
        fileName: 'yt-dlp_linux',
        expected: '/home/test/.cache/youtube-mcp-server/yt-dlp/test-version/yt-dlp_linux',
      },
      linuxOverride: {
        environment: {
          platform: 'linux',
          homeDirectory: '/home/test',
          env: { XDG_CACHE_HOME: '/custom' },
        },
        fileName: 'yt-dlp_linux',
        expected: '/custom/youtube-mcp-server/yt-dlp/test-version/yt-dlp_linux',
      },
      linuxRelative: {
        environment: {
          platform: 'linux',
          homeDirectory: '/home/test',
          env: { XDG_CACHE_HOME: 'relative' },
        },
        fileName: 'yt-dlp_linux',
        expected: '/home/test/.cache/youtube-mcp-server/yt-dlp/test-version/yt-dlp_linux',
      },
      macDefault: {
        environment: {
          platform: 'darwin',
          homeDirectory: '/Users/test',
          env: { XDG_CACHE_HOME: '/other', LOCALAPPDATA: '/other' },
        },
        fileName: 'yt-dlp_macos',
        expected: '/Users/test/Library/Caches/youtube-mcp-server/yt-dlp/test-version/yt-dlp_macos',
      },
      windowsDefault: {
        environment: { platform: 'win32', homeDirectory: 'C:\\Users\\test', env: {} },
        fileName: 'yt-dlp.exe',
        expected:
          'C:\\Users\\test\\AppData\\Local\\youtube-mcp-server\\yt-dlp\\test-version\\yt-dlp.exe',
      },
      windowsOverride: {
        environment: {
          platform: 'win32',
          homeDirectory: 'C:\\Users\\test',
          env: { LOCALAPPDATA: 'D:\\Cache' },
        },
        fileName: 'yt-dlp.exe',
        expected: 'D:\\Cache\\youtube-mcp-server\\yt-dlp\\test-version\\yt-dlp.exe',
      },
      windowsUnc: {
        environment: {
          platform: 'win32',
          homeDirectory: 'C:\\Users\\test',
          env: { LOCALAPPDATA: '\\\\server\\share\\cache' },
        },
        fileName: 'yt-dlp.exe',
        expected: '\\\\server\\share\\cache\\youtube-mcp-server\\yt-dlp\\test-version\\yt-dlp.exe',
      },
      windowsRooted: {
        environment: {
          platform: 'win32',
          homeDirectory: 'C:\\Users\\test',
          env: { LOCALAPPDATA: '\\relative' },
        },
        fileName: 'yt-dlp.exe',
        expected:
          'C:\\Users\\test\\AppData\\Local\\youtube-mcp-server\\yt-dlp\\test-version\\yt-dlp.exe',
      },
      invalidHome: {
        environment: { platform: 'linux', homeDirectory: 'relative', env: {} },
        fileName: 'yt-dlp_linux',
        expected: undefined,
      },
      unsupported: {
        environment: { platform: 'freebsd', homeDirectory: '/home/test', env: {} },
        fileName: 'yt-dlp_linux',
        expected: undefined,
      },
    } as const),
  )('$name', ({ data: { environment, fileName, expected } }) => {
    // Verify that the destination uses the supplied release.version independently of the current pinned release.
    const release = { ...getYtDlpRelease(fileName), version: 'test-version' }
    expect(resolveBinaryPath(release, environment)).toBe(expected)
  })
})
