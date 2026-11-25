import { expect, it, vi } from 'vitest'

import { findWslAuthStoreItem } from '#src/auth/store/wsl/findWslAuthStoreItem'
import { readWslAuthStoreRecord } from '#src/auth/store/wsl/readWslAuthStoreRecord'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { caseRows } from '#test/cases/helpers'
import { wslSecretServiceSuite } from '#test/cases/integration/auth/store/wsl/readWslAuthStoreRecord'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

import {
  pythonUnavailable,
  runWithFakeSecretService,
  type SpawnSecretService,
} from './runWithFakeSecretService.ts'

const { spawn } = vi.hoisted(() => ({ spawn: vi.fn<SpawnSecretService>() }))
vi.mock('node:child_process', async (original) => ({
  ...(await original<typeof import('node:child_process')>()),
  spawn,
}))
vi.mock('#src/auth/store/wsl/findWslAuthStoreItem', async (original) => ({
  ...(await original<typeof import('#src/auth/store/wsl/findWslAuthStoreItem')>()),
  findWslAuthStoreItem: vi.fn(),
}))

const cases = wslSecretServiceSuite.cases

const unavailable = { name: EN.AUTH_STORE_UNAVAILABLE, code: 3204 } as const

it.skipIf(pythonUnavailable).each(
  caseRows(cases.read, {
    found: { scenario: 'found', error: null, calls: 'SearchItems\nGetSecret\n' },
    replaced: {
      scenario: 'replaced',
      error: unavailable,
      calls: 'SearchItems\n',
    },
    duplicate: {
      scenario: 'duplicate',
      error: unavailable,
      calls: 'SearchItems\n',
    },
    relocked: {
      scenario: 'relocked',
      error: { name: EN.AUTH_STORE_LOCKED, code: 3203 },
      calls: 'SearchItems\nGetSecret\n',
    },
  }),
)('$name', async ({ data: { scenario, error, calls } }) => {
  vi.mocked(findWslAuthStoreItem).mockResolvedValueOnce(
    success({ collectionPath: '/test/collection', itemPath: '/test/item' }),
  )
  const actual = await runWithFakeSecretService(spawn, scenario, readWslAuthStoreRecord)
  expect(actual.calls).toBe(calls)
  if (error === null) {
    expect(actual.result).toStrictEqual(success('動画'))
  } else {
    expectAuthFailure(actual.result, error.name, error.code)
  }
})
