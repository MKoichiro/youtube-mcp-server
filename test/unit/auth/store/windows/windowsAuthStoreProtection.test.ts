import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { buffer } from 'node:stream/consumers'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  protectWindowsAuthRecord,
  readWindowsAuthStoreRecord,
} from '#src/auth/store/windows/windowsAuthStoreProtection'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { type Result, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { windowsAuthStoreProtectionSuite } from '#test/cases/unit/auth/store/windows/windowsAuthStoreProtection'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const { spawn, ciphertext } = vi.hoisted(() => ({
  spawn: vi.fn<(_path: string, _args: string[], _options: object) => EventEmitter>(),
  ciphertext: Buffer.from([0, 255, 128, 1]),
}))
vi.mock('node:child_process', () => ({ spawn }))
vi.mock('#src/auth/store/windows/createWindowsAuthStoreReader', () => ({
  createWindowsAuthStoreReader: (unprotect: (bytes: Buffer) => Promise<Result<string>>) => () =>
    unprotect(ciphertext),
}))

const cases = windowsAuthStoreProtectionSuite.cases
const originalPlatform = process.platform
const text = JSON.stringify({ label: '日本語 😀', value: 'example-private-value' })

/**
 * Configures the next mocked protection process to produce the chosen output and outcome.
 *
 * @param output - Bytes to emit on stdout when output succeeds.
 * @param outcome - Failure mode to simulate. Defaults to successful completion.
 * @returns A promise under received for the input bytes, or null if the stream fails.
 */
const prepareProcess = (
  output: Buffer,
  outcome: 'success' | 'exit' | 'launch' | 'input' | 'output' = 'success',
) => {
  const stdin = new PassThrough()
  const stdout = new PassThrough()
  const child = Object.assign(new EventEmitter(), { stdin, stdout })
  const received = buffer(stdin).catch(() => null)
  spawn.mockImplementationOnce(() => {
    if (outcome === 'input') {
      stdin.destroy(new Error(text))
    }
    setImmediate(() => {
      if (outcome === 'launch') {
        child.emit('error', new Error(text))
      }
      if (outcome === 'output') {
        stdout.destroy(new Error(text))
      } else {
        stdout.end(output)
      }
      child.emit('close', outcome === 'exit' ? 1 : 0)
    })
    return child
  })
  return { received }
}

beforeEach(() => {
  Object.defineProperty(process, 'platform', { value: 'win32' })
  vi.stubEnv('SystemRoot', 'C:\\Windows')
  spawn.mockReset()
})

afterEach(() => {
  vi.unstubAllEnvs()
  Object.defineProperty(process, 'platform', { value: originalPlatform })
})

describe('Windows auth store protection', () => {
  it(caseTitle(cases.protect), async () => {
    const { received } = prepareProcess(ciphertext)
    expect(await protectWindowsAuthRecord(text)).toStrictEqual(success(ciphertext))
    expect(await received).toEqual(Buffer.from(text, 'utf8'))
    expect(spawn).toHaveBeenCalledTimes(1)
    const [path, args, options] = spawn.mock.calls[0]!
    expect(path).toBe('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe')
    expect(args.join(' ')).not.toContain(text)
    const command = args.at(-1)
    expect(command).toContain('::Protect(')
    expect(command).toContain('::CurrentUser')
    expect(command).toContain('youtube-mcp-server/auth/state/v1')
    expect(options).toMatchObject({ stdio: ['pipe', 'pipe', 'ignore'] })
  })

  it(caseTitle(cases.unprotect), async () => {
    const { received } = prepareProcess(Buffer.from(text, 'utf8'))
    expect(await readWindowsAuthStoreRecord()).toStrictEqual(success(text))
    expect(await received).toEqual(ciphertext)
    const command = spawn.mock.calls[0]?.[1].at(-1)
    expect(command).toContain('::Unprotect(')
    expect(command).toContain('::CurrentUser')
    expect(command).toContain('youtube-mcp-server/auth/state/v1')
  })

  it(caseTitle(cases.invalidUtf8), async () => {
    prepareProcess(Buffer.from([0xc3, 0x28]))
    expectAuthFailure(await readWindowsAuthStoreRecord(), EN.AUTH_STORE_UNAVAILABLE, 3204)
  })

  it.each(
    caseRows(cases.processFailure, {
      exit: 'exit',
      launch: 'launch',
      input: 'input',
      output: 'output',
    } as const),
  )('$name', async ({ data }) => {
    prepareProcess(Buffer.from(text), data)
    const error = expectAuthFailure(
      await protectWindowsAuthRecord(text),
      EN.AUTH_STORE_UNAVAILABLE,
      3204,
    )
    expect(error.message).not.toContain('example-private-value')
  })

  it.each(
    caseRows(cases.unsupported, {
      otherOs: { platform: 'linux', root: 'C:\\Windows' },
      missing: { platform: 'win32', root: '' },
      relative: { platform: 'win32', root: 'C:relative' },
      driveMissing: { platform: 'win32', root: '\\Windows' },
    }),
  )('$name', async ({ data: { platform, root } }) => {
    Object.defineProperty(process, 'platform', { value: platform })
    vi.stubEnv('SystemRoot', root)
    expectAuthFailure(await protectWindowsAuthRecord(text), EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(spawn).not.toHaveBeenCalled()
  })
})
