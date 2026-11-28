import { homedir } from 'node:os'
import { posix, win32 } from 'node:path'

import type { YtDlpRelease } from '#src/ytDlp/binary/release'

/** Environment used to calculate the cache path. Defaults to the current process. */
export type BinaryPathEnvironment = {
  readonly platform: NodeJS.Platform
  readonly homeDirectory: string
  readonly env: Readonly<NodeJS.ProcessEnv>
}

/**
 * Resolves the absolute cache path of the pinned executable.
 *
 * @remarks
 * On Linux or WSL, XDG_CACHE_HOME supplies the cache root when absolute.
 * On Windows, LOCALAPPDATA serves the same purpose.
 * Path resolution performs no filesystem access or downloading.
 *
 * @param release - Release metadata containing the version and asset name.
 * @param environment - Optional execution environment, useful for tests. Defaults to the current environment.
 * @returns The destination, or undefined for an unsupported OS or an unresolvable absolute path.
 *
 * @example
 * For yt-dlp version 2026.10.26 with no environment override for the cache root.
 *
 * ```ts
 * // Linux or WSL
 * resolveBinaryPath(getYtDlpRelease('yt-dlp_linux'), {
 *   platform: 'linux',
 *   homeDirectory: '/home/example',
 *   env: {},
 * })
 * // => /home/example/.cache/youtube-mcp-server/yt-dlp/2026.10.26/yt-dlp_linux
 *
 * // macOS
 * resolveBinaryPath(getYtDlpRelease('yt-dlp_macos'), {
 *   platform: 'darwin',
 *   homeDirectory: '/Users/example',
 *   env: {},
 * })
 * // => /Users/example/Library/Caches/youtube-mcp-server/yt-dlp/2026.10.26/yt-dlp_macos
 *
 * // Windows
 * resolveBinaryPath(getYtDlpRelease('yt-dlp.exe'), {
 *   platform: 'win32',
 *   homeDirectory: 'C:\\Users\\example',
 *   env: {},
 * })
 * // => C:\Users\example\AppData\Local\youtube-mcp-server\yt-dlp\2026.10.26\yt-dlp.exe
 * ```
 */
export const resolveBinaryPath = (
  release: YtDlpRelease,
  environment: BinaryPathEnvironment = {
    platform: process.platform,
    homeDirectory: homedir(),
    env: process.env,
  },
): string | undefined => {
  const { platform, homeDirectory, env } = environment
  const paths = platform === 'win32' ? win32 : posix

  /**
   * Checks that the platform can identify an absolute cache root.
   *
   * @param value - Directory path from the environment, if present.
   * @returns True for an absolute path with a drive or share on Windows, or an absolute POSIX path.
   */
  const isAbsolute = (value: string | undefined): value is string =>
    value !== undefined &&
    paths.isAbsolute(value) &&
    (platform !== 'win32' || paths.parse(value).root.length > 1)

  let cacheDirectory: string

  switch (platform) {
    case 'linux':
      if (isAbsolute(env.XDG_CACHE_HOME)) {
        cacheDirectory = env.XDG_CACHE_HOME
      } else if (isAbsolute(homeDirectory)) {
        cacheDirectory = paths.join(homeDirectory, '.cache')
      } else {
        return undefined
      }
      break

    case 'darwin':
      if (!isAbsolute(homeDirectory)) {
        return undefined
      }
      cacheDirectory = paths.join(homeDirectory, 'Library', 'Caches')
      break

    case 'win32':
      if (isAbsolute(env.LOCALAPPDATA)) {
        cacheDirectory = env.LOCALAPPDATA
      } else if (isAbsolute(homeDirectory)) {
        cacheDirectory = paths.join(homeDirectory, 'AppData', 'Local')
      } else {
        return undefined
      }
      break

    default:
      return undefined
  }

  return paths.join(
    cacheDirectory,
    'youtube-mcp-server',
    'yt-dlp',
    release.version,
    release.fileName,
  )
}
