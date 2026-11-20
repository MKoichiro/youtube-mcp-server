import { homedir } from 'node:os'
import { posix, win32 } from 'node:path'

import type { YtDlpRelease } from '#src/ytDlp/binary/release'

/** 保存先の計算に必要な環境情報．通常は現在のプロセスから取得する． */
export type BinaryPathEnvironment = {
  readonly platform: NodeJS.Platform
  readonly homeDirectory: string
  readonly env: Readonly<NodeJS.ProcessEnv>
}

/**
 * 指定版の実行ファイルを保存する絶対パスを返す．
 *
 * @remarks
 * Linux／WSL では `XDG_CACHE_HOME`，Windows では `LOCALAPPDATA` が有効な
 * 絶対パスなら，そのディレクトリを保存先の起点にする．
 * ディレクトリの作成，存在確認，ダウンロードは行わない．
 *
 * @param release - 保存する版と配布ファイル名を含む取得情報．
 * @param environment - テストなどで明示できる実行環境．省略時は現在の環境．
 * @returns 保存先．対象外の OS，または絶対パスを決められない場合は `undefined`．
 *
 * @example
 * yt-dlp が `2026.10.26` で，保存先を指定する環境変数が未設定の場合．
 *
 * ```ts
 * // Linux／WSL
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
