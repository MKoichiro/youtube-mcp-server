import type { ChildProcess, SpawnOptions } from 'node:child_process'
import { existsSync } from 'node:fs'
import { text } from 'node:stream/consumers'
import { fileURLToPath } from 'node:url'

import { type Mock, vi } from 'vitest'

export type SpawnSecretService = (
  path: string,
  args: string[],
  options: SpawnOptions,
) => ChildProcess

const native = await vi.importActual<typeof import('node:child_process')>('node:child_process')
const fixture = fileURLToPath(new URL('./fakeSecretService.py', import.meta.url))
export const pythonUnavailable = process.platform !== 'linux' || !existsSync('/usr/bin/python3')

/** 製品が渡した Python プログラムを起動し，D-Bus の応答を差し替えて呼び出しを観測する． */
export const runWithFakeSecretService = async <T>(
  spawn: Mock<SpawnSecretService>,
  scenario: string,
  operation: () => Promise<T>,
) => {
  let trace: Promise<string> | undefined
  spawn.mockImplementationOnce((path, args, options) => {
    const command = args.indexOf('-c')
    if (command < 0) {
      throw new Error('Missing Python command')
    }
    const inherited = Array.isArray(options.stdio) ? options.stdio.slice(3) : []
    const child = native.spawn(
      path,
      [...args.slice(0, command), fixture, scenario, ...args.slice(command + 1)],
      { ...options, stdio: ['pipe', 'pipe', 'pipe', ...inherited] },
    )
    trace = child.stderr === null ? undefined : text(child.stderr)
    return child
  })
  const result = await operation()
  return { result, calls: await trace }
}
