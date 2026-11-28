import { readFile } from 'node:fs/promises'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getYtDlpRelease } from '#src/ytDlp/binary/release'
import { resolveCurrentYtDlpRelease } from '#src/ytDlp/binary/resolveCurrentYtDlpRelease'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { resolveCurrentYtDlpReleaseSuite } from '#test/cases/unit/ytDlp/binary/resolveCurrentYtDlpRelease'

vi.mock('node:fs/promises', () => ({ readFile: vi.fn() }))

const cases = resolveCurrentYtDlpReleaseSuite.cases
const originalPlatform = process.platform
const originalArch = process.arch

/**
 * Replace only the value and preserve the original property attributes.
 *
 * @param platform - Operating system exposed through process.platform.
 * @param arch - Architecture exposed through process.arch.
 * @returns No value. Replaces the two process property values.
 */
const setRuntime = (platform: NodeJS.Platform, arch: NodeJS.Architecture): void => {
  Object.defineProperties(process, { platform: { value: platform }, arch: { value: arch } })
}

/**
 * Place the path at line end as in real maps, whether the loader appears on the first or last line.
 *
 * @param path - Mapped file path to place at the end of the line.
 * @returns A maps record with a fixed address range and device.
 */
const mapsLine = (path: string): string => `1000-2000 r-xp 00000000 08:01 1234 ${path}`
const glibc = mapsLine('/lib/ld-linux-x86-64.so.2')
const musl = mapsLine('/lib/ld-musl-aarch64.so.1')

beforeEach(() => {
  setRuntime('linux', 'x64')
  vi.mocked(readFile).mockReset()
})

afterEach(() => {
  setRuntime(originalPlatform, originalArch)
})

describe('resolveCurrentYtDlpRelease', () => {
  it.each(
    caseRows(cases.linuxMaps, {
      glibc: ['x64', `${glibc}\n${mapsLine('/opt/bin/node')}`, 'yt-dlp_linux'],
      musl: ['arm64', `${mapsLine('/opt/bin/node')}\n${musl}`, 'yt-dlp_musllinux_aarch64'],
      versioned: ['x64', mapsLine('/usr/lib/ld-2.31.so'), 'yt-dlp_linux'],
      muslLib: ['x64', mapsLine('/usr/lib/libc.musl-x86_64.so.1'), 'yt-dlp_musllinux'],
      ambiguous: ['x64', `${glibc}\n${mapsLine('/lib/ld-musl-x86_64.so.1')}`, undefined],
      unknown: ['x64', mapsLine('/lib/ld-linux-x86-64.so.2/ld-musl-x86_64.so.1.bak'), undefined],
    } as const),
  )('$name', async ({ data: [arch, maps, asset] }) => {
    setRuntime('linux', arch)
    vi.mocked(readFile).mockResolvedValue(maps)
    const { signal } = new AbortController()

    await expect(resolveCurrentYtDlpRelease(signal)).resolves.toEqual(
      asset === undefined ? undefined : getYtDlpRelease(asset),
    )
    expect(readFile).toHaveBeenCalledExactlyOnceWith('/proc/self/maps', {
      encoding: 'utf8',
      signal,
    })
  })

  it.each(
    caseRows(cases.otherPlatform, {
      windows: ['win32', 'x64', 'yt-dlp.exe'],
      mac: ['darwin', 'arm64', 'yt-dlp_macos'],
      unsupported: ['freebsd', 'x64', undefined],
    } as const),
  )('$name', async ({ data: [platform, arch, asset] }) => {
    setRuntime(platform, arch)
    await expect(resolveCurrentYtDlpRelease(new AbortController().signal)).resolves.toEqual(
      asset === undefined ? undefined : getYtDlpRelease(asset),
    )
    expect(readFile).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.readError), async () => {
    const error = new Error('maps read failed')
    vi.mocked(readFile).mockRejectedValue(error)
    await expect(resolveCurrentYtDlpRelease(new AbortController().signal)).rejects.toBe(error)
  })

  it(caseTitle(cases.preAborted), async () => {
    const reason = new Error('already cancelled')
    await expect(resolveCurrentYtDlpRelease(AbortSignal.abort(reason))).rejects.toBe(reason)
    expect(readFile).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.midReadAbort, { readFailed: 'failure', readSucceeded: 'success' } as const),
  )('$name', async ({ data: outcome }) => {
    const controller = new AbortController()
    const reason = new Error('cancelled during read')
    let finishRead: (() => void) | undefined
    vi.mocked(readFile).mockImplementation(
      () =>
        new Promise<string>((resolve, reject) => {
          finishRead =
            outcome === 'failure'
              ? () => reject(new DOMException('read aborted', 'AbortError'))
              : () => resolve(glibc)
        }),
    )
    const result = resolveCurrentYtDlpRelease(controller.signal)

    expect(readFile).toHaveBeenCalledExactlyOnceWith('/proc/self/maps', {
      encoding: 'utf8',
      signal: controller.signal,
    })
    controller.abort(reason)
    if (!finishRead) {
      throw new Error('Expected a pending maps read')
    }
    finishRead()
    await expect(result).rejects.toBe(reason)
  })
})
