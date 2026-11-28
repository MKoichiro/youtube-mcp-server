import { ChildProcess, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { text } from 'node:stream/consumers'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { startYtDlpProcess } from '#src/ytDlp/process/startYtDlpProcess'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { startYtDlpProcessSuite } from '#test/cases/unit/ytDlp/process/startYtDlpProcess'

vi.mock('node:child_process', { spy: true })

const cases = startYtDlpProcessSuite.cases
const originalPlatform = process.platform

beforeEach(() => {
  vi.mocked(spawn).mockClear()
})

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: originalPlatform })
})

describe('startYtDlpProcess', () => {
  it.each(
    caseRows(cases.spawnOptions, {
      linux: ['linux', true],
      mac: ['darwin', true],
      windows: ['win32', false],
    } as const),
  )('$name', ({ data: [platform, detached] }) => {
    Object.defineProperty(process, 'platform', { value: platform })
    const child = new ChildProcess()
    vi.mocked(spawn).mockReturnValueOnce(child)
    const binaryPath = '/cache path/yt-dlp'
    const args = Object.freeze(['--output', 'name with spaces & symbols.vtt', '--list-subs'])

    expect(startYtDlpProcess(binaryPath, args)).toBe(child)
    expect(spawn).toHaveBeenCalledExactlyOnceWith(
      binaryPath,
      [
        '--ignore-config',
        '--no-cache-dir',
        '--no-js-runtimes',
        '--js-runtimes',
        `node:${process.execPath}`,
        '--no-playlist',
        '--skip-download',
        '--retries',
        '1',
        '--extractor-retries',
        '1',
        '--retry-sleep',
        'http:1',
        '--retry-sleep',
        'extractor:1',
        ...args,
      ],
      {
        shell: false,
        windowsHide: true,
        detached,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )
  })

  it.skipIf(originalPlatform === 'win32')(caseTitle(cases.realOutput), async () => {
    const directory = await mkdtemp(join(tmpdir(), 'yt-dlp-spawn-'))
    try {
      const binaryPath = join(directory, 'test executable')
      // Echo the caller's trailing arguments directly without shell reinterpretation.
      await writeFile(
        binaryPath,
        [
          '#!/bin/sh',
          'for item do last="$item"; done',
          'printf "%s" "$last"',
          'printf "%s" "fixture diagnostic" >&2',
          'exit 7',
          '',
        ].join('\n'),
        { mode: 0o700 },
      )
      const lastArgument = 'a value & more (literal)'
      const child = startYtDlpProcess(binaryPath, [lastArgument])
      const [out, err, status] = await Promise.all([
        text(child.stdout),
        text(child.stderr),
        once(child, 'close'),
      ])

      expect(child.stdin).toBeNull()
      expect(out).toBe(lastArgument)
      expect(err).toBe('fixture diagnostic')
      expect(status).toEqual([7, null])
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })

  it(caseTitle(cases.missingExecutable), async () => {
    const directory = await mkdtemp(join(tmpdir(), 'yt-dlp-spawn-'))
    try {
      const child = startYtDlpProcess(join(directory, 'missing'), [])
      // Await close directly since events.once(child, 'close') also rejects on error.
      const closed = new Promise<void>((resolve) => child.once('close', () => resolve()))
      await expect(once(child, 'error')).resolves.toMatchObject([{ code: 'ENOENT' }])
      await closed
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })
})
