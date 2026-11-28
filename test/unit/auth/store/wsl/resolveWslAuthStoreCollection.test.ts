import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resolveWslAuthStoreCollection } from '#src/auth/store/wsl/resolveWslAuthStoreCollection'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { resolveWslAuthStoreCollectionSuite } from '#test/cases/unit/auth/store/wsl/resolveWslAuthStoreCollection'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const { execute } = vi.hoisted(() => ({
  execute: vi.fn<(file: string, args: string[], options: object) => Promise<{ stdout: string }>>(),
}))
vi.mock('node:child_process', async () => {
  const { promisify } = await import('node:util')
  return { execFile: Object.assign(vi.fn(), { [promisify.custom]: execute }) }
})

const cases = resolveWslAuthStoreCollectionSuite.cases
const originalPlatform = process.platform
const collection = '/org/freedesktop/secrets/collection/Example_2'
const service = 'org.freedesktop.secrets'
/**
 * Encodes a D-Bus response for the mocked command.
 *
 * @param type - Signature of the returned value.
 * @param data - Payload to encode.
 * @returns A command result with a JSON stdout string.
 */
const reply = (type: string, data: unknown) => ({ stdout: JSON.stringify({ type, data }) })

beforeEach(() => {
  Object.defineProperty(process, 'platform', { value: 'linux' })
  execute.mockReset()
})

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: originalPlatform })
})

describe('resolveWslAuthStoreCollection', () => {
  it(caseTitle(cases.currentState), async () => {
    execute
      .mockResolvedValueOnce(reply('o', [collection]))
      .mockResolvedValueOnce(reply('b', false))
      .mockResolvedValueOnce(reply('o', [collection]))
      .mockResolvedValueOnce(reply('b', true))
    expect(await resolveWslAuthStoreCollection()).toStrictEqual(success(collection))
    expectAuthFailure(await resolveWslAuthStoreCollection(), EN.AUTH_STORE_LOCKED, 3203)

    const alias = [
      'call',
      service,
      '/org/freedesktop/secrets',
      'org.freedesktop.Secret.Service',
      'ReadAlias',
      's',
      'default',
    ]
    const property = [
      'get-property',
      service,
      collection,
      'org.freedesktop.Secret.Collection',
      'Locked',
    ]
    const expected = [alias, property, alias, property].map((args) => [
      '/usr/bin/busctl',
      ['--user', '--json=short', ...args],
      { encoding: 'utf8', timeout: 10_000, maxBuffer: 64 * 1024 },
    ])
    expect(execute.mock.calls).toStrictEqual(expected)
  })

  it(caseTitle(cases.unsupported), async () => {
    Object.defineProperty(process, 'platform', { value: 'win32' })
    expectAuthFailure(await resolveWslAuthStoreCollection(), EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(execute).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.alias, {
      unset: reply('o', ['/']),
      empty: reply('o', []),
      multiple: reply('o', [collection, collection]),
      relative: reply('o', ['relative']),
      malformedPath: reply('o', ['/invalid//path']),
      signature: reply('s', [collection]),
      malformedJson: { stdout: '{' },
    }),
  )('$name', async ({ data }) => {
    execute.mockResolvedValueOnce(data)
    expectAuthFailure(await resolveWslAuthStoreCollection(), EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(execute).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.lockProperty, {
      signature: reply('s', false),
      wrapped: reply('b', [false]),
      string: reply('b', 'false'),
      missing: { stdout: '{"type":"b"}' },
      malformedJson: { stdout: 'not JSON' },
    }),
  )('$name', async ({ data }) => {
    execute.mockResolvedValueOnce(reply('o', [collection])).mockResolvedValueOnce(data)
    expectAuthFailure(await resolveWslAuthStoreCollection(), EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(execute).toHaveBeenCalledTimes(2)
  })

  it.each(caseRows(cases.queryFailure, { alias: 1, property: 2 }))(
    '$name',
    async ({ data: calls }) => {
      if (calls === 2) {
        execute.mockResolvedValueOnce(reply('o', [collection]))
      }
      execute.mockRejectedValueOnce(new Error('metadata query failed'))
      expectAuthFailure(await resolveWslAuthStoreCollection(), EN.AUTH_STORE_UNAVAILABLE, 3204)
      expect(execute).toHaveBeenCalledTimes(calls)
    },
  )
})
