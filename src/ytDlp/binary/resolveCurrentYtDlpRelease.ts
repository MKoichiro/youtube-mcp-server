import { readFile } from 'node:fs/promises'

import { getYtDlpRelease, type YtDlpRelease } from '#src/ytDlp/binary/release'
import { type LinuxCLibrary, selectYtDlpAsset } from '#src/ytDlp/binary/selectYtDlpAsset'

/**
 * Identifies the C library used by Node.js to select the correct Linux yt-dlp asset.
 *
 * @remarks
 * Linux exposes paths mapped into the current process in /proc/self/maps.
 * For example, ld-linux-x86-64.so.2 indicates glibc and ld-musl-x86_64.so.1 indicates musl.
 *
 * @param signal - Signal that cancels the /proc/self/maps read on request cancellation or deadline expiry.
 * @returns 'glibc' or 'musl' when detected unambiguously, or undefined if both or neither are present.
 * @throws The signal's reason on cancellation, or the underlying read error.
 */
const detectLinuxCLibrary = async (signal: AbortSignal): Promise<LinuxCLibrary | undefined> => {
  let maps: string
  try {
    maps = await readFile('/proc/self/maps', { encoding: 'utf8', signal })
  } catch (error) {
    // Translate readFile's AbortError back to the caller's abort reason.
    signal.throwIfAborted()
    throw error
  }

  // Match loader basenames at line ends to avoid matching directory names.
  const hasGlibc = /\/(?:ld-linux-x86-64\.so\.2|ld-linux-aarch64\.so\.1|ld-2\.\d+\.so)$/m.test(maps)
  const hasMusl = /\/(?:ld-musl-|libc\.musl-)(?:x86_64|aarch64)\.so\.1$/m.test(maps)
  if (hasGlibc === hasMusl) {
    return undefined
  }
  return hasGlibc ? 'glibc' : 'musl'
}

/**
 * Selects a pinned yt-dlp release asset for the running Node.js environment.
 *
 * @param signal - Signal for cancellation or deadline expiry of the subtitle request.
 * @returns Release metadata, or undefined when a unique asset cannot be identified.
 * @throws The abort reason or an error reading Linux process information.
 *
 * @example
 * ```ts
 * const release = await resolveCurrentYtDlpRelease(signal)
 * // Ubuntu (glibc, x64): release?.fileName is 'yt-dlp_linux'.
 * // macOS (arm64): 'yt-dlp_macos'. Windows (x64): 'yt-dlp.exe'.
 * ```
 */
export const resolveCurrentYtDlpRelease = async (
  signal: AbortSignal,
): Promise<YtDlpRelease | undefined> => {
  // Identify the C library when running on Linux.
  signal.throwIfAborted()
  const cLibrary = process.platform === 'linux' ? await detectLinuxCLibrary(signal) : undefined
  signal.throwIfAborted()

  const asset = selectYtDlpAsset(process.platform, process.arch, cLibrary)
  return asset === undefined ? undefined : getYtDlpRelease(asset)
}
