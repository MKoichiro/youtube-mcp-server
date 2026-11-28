import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'

import {
  findWslAuthStoreItem,
  type WslAuthStoreItemLocation,
} from '#src/auth/store/wsl/findWslAuthStoreItem'
import { resolveWslAuthStoreCollection } from '#src/auth/store/wsl/resolveWslAuthStoreCollection'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { findWslAuthStoreItemSuite } from '#test/cases/unit/auth/store/wsl/findWslAuthStoreItem'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const { execute } = vi.hoisted(() => ({
  execute: vi.fn<(file: string, args: string[], options: object) => Promise<{ stdout: string }>>(),
}))
vi.mock('node:child_process', async () => {
  const { promisify } = await import('node:util')
  return { execFile: Object.assign(vi.fn(), { [promisify.custom]: execute }) }
})
vi.mock('#src/auth/store/wsl/resolveWslAuthStoreCollection', () => ({
  resolveWslAuthStoreCollection: vi.fn(),
}))

const cases = findWslAuthStoreItemSuite.cases
const collectionPath = '/org/freedesktop/secrets/collection/Example_2'
const itemPath = '/org/freedesktop/secrets/item/7'
/**
 * Builds a JSON bus reply for the simulated command.
 *
 * @param type - D-Bus type signature.
 * @param data - Payload to encode.
 * @returns A command result with serialized stdout.
 */
const reply = (type: string, data: unknown) => ({ stdout: JSON.stringify({ type, data }) })
/**
 * Builds a Secret Service search reply.
 *
 * @param paths - Object paths returned by the simulated search.
 * @returns A command result containing the matching object paths.
 */
const search = (...paths: string[]) => reply('ao', [paths])
const locked = reply('b', true)
const unlocked = reply('b', false)
const problem = new Error('metadata query failed')

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(resolveWslAuthStoreCollection).mockResolvedValue(success(collectionPath))
})

describe('findWslAuthStoreItem', () => {
  it(caseTitle(cases.locationType), () => {
    expectTypeOf<WslAuthStoreItemLocation>().toEqualTypeOf<{
      readonly collectionPath: string
      readonly itemPath: string | null
    }>()
    expectTypeOf(findWslAuthStoreItem).returns.resolves.toEqualTypeOf<
      Result<WslAuthStoreItemLocation>
    >()
  })

  it(caseTitle(cases.single), async () => {
    execute
      .mockResolvedValueOnce(search(itemPath))
      .mockResolvedValueOnce(unlocked)
      .mockResolvedValueOnce(unlocked)
    expect(await findWslAuthStoreItem()).toStrictEqual(success({ collectionPath, itemPath }))
    const prefix = ['--user', '--json=short']
    const service = 'org.freedesktop.secrets'
    expect(execute.mock.calls.map(([, args]) => args)).toStrictEqual([
      [
        ...prefix,
        'call',
        service,
        collectionPath,
        'org.freedesktop.Secret.Collection',
        'SearchItems',
        'a{ss}',
        '2',
        'application',
        'youtube-mcp-server',
        'record',
        'auth-state',
      ],
      [
        ...prefix,
        'get-property',
        service,
        collectionPath,
        'org.freedesktop.Secret.Collection',
        'Locked',
      ],
      [...prefix, 'get-property', service, itemPath, 'org.freedesktop.Secret.Item', 'Locked'],
    ])
  })

  it(caseTitle(cases.absent), async () => {
    execute.mockResolvedValueOnce(search()).mockResolvedValueOnce(unlocked)
    expect(await findWslAuthStoreItem()).toStrictEqual(success({ collectionPath, itemPath: null }))
    expect(execute).toHaveBeenCalledTimes(2)
  })

  it.each(
    caseRows(cases.resolution, {
      locked: failure(EN.AUTH_STORE_LOCKED),
      unavailable: failure(EN.AUTH_STORE_UNAVAILABLE),
    }),
  )('$name', async ({ data: original }) => {
    vi.mocked(resolveWslAuthStoreCollection).mockResolvedValueOnce(original)
    expect(await findWslAuthStoreItem()).toBe(original)
    expect(execute).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.relocked, { noMatch: search(), match: search(itemPath), failed: null }))(
    '$name',
    async ({ data }) => {
      if (data === null) {
        execute.mockRejectedValueOnce(problem)
      } else {
        execute.mockResolvedValueOnce(data)
      }
      execute.mockResolvedValueOnce(locked)
      expectAuthFailure(await findWslAuthStoreItem(), EN.AUTH_STORE_LOCKED, 3203)
      expect(execute).toHaveBeenCalledTimes(2)
    },
  )

  it.each(
    caseRows(cases.invalid, {
      ambiguous: search(itemPath, '/org/freedesktop/secrets/item/8'),
      root: search('/'),
      relative: search('relative'),
      signature: reply('as', [[itemPath]]),
      flat: reply('ao', [itemPath]),
      missing: reply('ao', []),
      malformed: { stdout: '{' },
      rejected: null,
    }),
  )('$name', async ({ data }) => {
    if (data === null) {
      execute.mockRejectedValueOnce(problem)
    } else {
      execute.mockResolvedValueOnce(data)
    }
    execute.mockResolvedValueOnce(unlocked)
    expectAuthFailure(await findWslAuthStoreItem(), EN.AUTH_STORE_UNAVAILABLE, 3204)
    expect(execute).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.itemLocked), async () => {
    execute
      .mockResolvedValueOnce(search(itemPath))
      .mockResolvedValueOnce(unlocked)
      .mockResolvedValueOnce(locked)
    expectAuthFailure(await findWslAuthStoreItem(), EN.AUTH_STORE_LOCKED, 3203)
    expect(execute).toHaveBeenCalledTimes(3)
  })

  it.each(caseRows(cases.propertyFailure, { collection: false, item: true }))(
    '$name',
    async ({ data: failItem }) => {
      execute.mockResolvedValueOnce(search(itemPath))
      if (failItem) {
        execute.mockResolvedValueOnce(unlocked)
      }
      execute.mockRejectedValueOnce(problem)
      expectAuthFailure(await findWslAuthStoreItem(), EN.AUTH_STORE_UNAVAILABLE, 3204)
      expect(execute).toHaveBeenCalledTimes(failItem ? 3 : 2)
    },
  )
})
