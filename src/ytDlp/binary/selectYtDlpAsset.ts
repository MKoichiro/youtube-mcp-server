import type { YtDlpAssetName } from '#src/ytDlp/binary/release'

/** Linux 向け配布物を区別する C ライブラリの種類． */
export type LinuxCLibrary = 'glibc' | 'musl'

/**
 * 実行環境に対応する，指定版の yt-dlp の配布ファイル名を返す．
 *
 * @param platform - `process.platform` が示す OS．
 * @param arch - `process.arch` が示す Node.js の CPU アーキテクチャ．
 * @param cLibrary - Linux で使う C ライブラリの種類．判別できない場合は省略する．
 * @returns 配布ファイル名．対応するものを特定できない場合は `undefined`．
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
