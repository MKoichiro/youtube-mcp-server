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

/**
 * Run the Python program supplied by the application and observe its calls using stubbed D-Bus responses.
 *
 * @typeParam T - Value produced by the store operation.
 * @param spawn - Mock used to run the application's Python code against the D-Bus fixture.
 * @param scenario - Selects the fake Secret Service response sequence.
 * @param operation - Store operation to run after installing the mock.
 * @returns The operation result and captured calls, or `undefined` for the trace if no stderr was available.
 * @throws Propagates failures from the operation or trace read.
 */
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
