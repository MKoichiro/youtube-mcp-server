import { readFile } from 'node:fs/promises'

import { getYtDlpRelease, type YtDlpRelease } from '#src/ytDlp/binary/release'
import { type LinuxCLibrary, selectYtDlpAsset } from '#src/ytDlp/binary/selectYtDlpAsset'

/**
 * Linux 用の yt-dlp を選ぶために，Node.js が使っている C ライブラリが glibc か musl かを調べる．
 *
 * @remarks
 * Node.js が `/proc/self/maps` を読むと，自分のメモリに読み込まれているファイルのパスが分かる．
 * 例えば `ld-linux-x86-64.so.2` は glibc の目印で，`ld-musl-x86_64.so.1` は musl の目印になる．
 *
 * @param signal - 字幕取得のキャンセル時や期限に達したときに，`/proc/self/maps` の読み取りを中止するためのシグナル．
 * @returns 判別できた場合は `'glibc'` または `'musl'`．両方の目印がある場合や，どちらもない場合は `undefined`．
 * @throws 読み取りを中止した場合は `signal.reason`．それ以外の理由で読み取りに失敗した場合は，そのエラー．
 */
const detectLinuxCLibrary = async (signal: AbortSignal): Promise<LinuxCLibrary | undefined> => {
  let maps: string
  try {
    maps = await readFile('/proc/self/maps', { encoding: 'utf8', signal })
  } catch (error) {
    // readFile が返す AbortError を，呼び出し元が指定した中止理由に戻す．
    signal.throwIfAborted()
    throw error
  }

  // ディレクトリ名の部分一致を避け，各行の末尾にあるローダーのファイル名を照合する．
  const hasGlibc = /\/(?:ld-linux-x86-64\.so\.2|ld-linux-aarch64\.so\.1|ld-2\.\d+\.so)$/m.test(maps)
  const hasMusl = /\/(?:ld-musl-|libc\.musl-)(?:x86_64|aarch64)\.so\.1$/m.test(maps)
  if (hasGlibc === hasMusl) {
    return undefined
  }
  return hasGlibc ? 'glibc' : 'musl'
}

/**
 * 実行中の Node.js に合わせて，取得する yt-dlp の指定版と配布物を決める．
 *
 * @param signal - 字幕取得全体の中止・期限を伝えるシグナル．
 * @returns 指定版の取得情報．配布物を一意に選べない場合は `undefined`．
 * @throws 中止された場合はその理由．Linux のプロセス情報を読めない場合は読み取りエラー．
 *
 * @example
 * ```ts
 * const release = await resolveCurrentYtDlpRelease(signal)
 * // Ubuntu（glibc，x64）では release?.fileName は 'yt-dlp_linux'
 * // macOS（arm64）では 'yt-dlp_macos'，Windows（x64）では 'yt-dlp.exe'
 * ```
 */
export const resolveCurrentYtDlpRelease = async (
  signal: AbortSignal,
): Promise<YtDlpRelease | undefined> => {
  // linux なら C ライブラリを特定する．
  signal.throwIfAborted()
  const cLibrary = process.platform === 'linux' ? await detectLinuxCLibrary(signal) : undefined
  signal.throwIfAborted()

  const asset = selectYtDlpAsset(process.platform, process.arch, cLibrary)
  return asset === undefined ? undefined : getYtDlpRelease(asset)
}
