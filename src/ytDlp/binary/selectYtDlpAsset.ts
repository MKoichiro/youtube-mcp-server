import type { YtDlpAssetName } from '#src/ytDlp/binary/release'

/**
 * C library families used to select Linux release assets.
 *
 * @inline
 */
export type LinuxCLibrary = 'glibc' | 'musl'

/**
 * Selects the pinned yt-dlp asset name for the execution environment.
 *
 * @param platform - Operating system reported by process.platform.
 * @param arch - Node.js CPU architecture reported by process.arch.
 * @param cLibrary - C library used on Linux. Omit when unknown.
 * @returns Asset name, or undefined if the platform cannot be matched.
 *
 * @example
 * ```ts
 * selectYtDlpAsset('linux', 'x64', 'glibc') // => 'yt-dlp_linux'
 * selectYtDlpAsset('linux', 'arm64', 'musl') // => 'yt-dlp_musllinux_aarch64'
 * selectYtDlpAsset('darwin', 'arm64') // => 'yt-dlp_macos'
 * selectYtDlpAsset('win32', 'x64') // => 'yt-dlp.exe'
 * selectYtDlpAsset('linux', 'x64') // => undefined
 * ```
 */
export const selectYtDlpAsset = (
  platform: NodeJS.Platform,
  arch: NodeJS.Architecture,
  cLibrary?: LinuxCLibrary,
): YtDlpAssetName | undefined => {
  if (arch !== 'x64' && arch !== 'arm64') {
    return undefined
  }

  switch (platform) {
    case 'darwin':
      return 'yt-dlp_macos'
    case 'win32':
      return arch === 'x64' ? 'yt-dlp.exe' : 'yt-dlp_arm64.exe'
    case 'linux':
      if (cLibrary === 'glibc') {
        return arch === 'x64' ? 'yt-dlp_linux' : 'yt-dlp_linux_aarch64'
      }
      if (cLibrary === 'musl') {
        return arch === 'x64' ? 'yt-dlp_musllinux' : 'yt-dlp_musllinux_aarch64'
      }
      return undefined
    default:
      return undefined
  }
}
