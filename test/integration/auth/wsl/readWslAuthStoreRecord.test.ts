import { expect, it, vi } from 'vitest'

import { failure, success } from '#lib/result/index'
import { findWslAuthStoreItem } from '#src/auth/wsl/findWslAuthStoreItem'
import { readWslAuthStoreRecord } from '#src/auth/wsl/readWslAuthStoreRecord'
import { caseRows } from '#test/cases/helpers'
import { wslSecretServiceSuite } from '#test/cases/integration/auth/wsl/readWslAuthStoreRecord'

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
vi.mock('#src/auth/wsl/findWslAuthStoreItem', async (original) => ({
  ...(await original<typeof import('#src/auth/wsl/findWslAuthStoreItem')>()),
  findWslAuthStoreItem: vi.fn(),
}))

const cases = wslSecretServiceSuite.cases

it.skipIf(pythonUnavailable).each(
  caseRows(cases.read, {
    found: { scenario: 'found', result: success('動画'), calls: 'SearchItems\nGetSecret\n' },
    replaced: { scenario: 'replaced', result: failure('unavailable'), calls: 'SearchItems\n' },
    duplicate: { scenario: 'duplicate', result: failure('unavailable'), calls: 'SearchItems\n' },
    relocked: {
      scenario: 'relocked',
      result: failure('locked'),
      calls: 'SearchItems\nGetSecret\n',
    },
  }),
)('$name', async ({ data: { scenario, result, calls } }) => {
  vi.mocked(findWslAuthStoreItem).mockResolvedValueOnce(
    success({ collectionPath: '/test/collection', itemPath: '/test/item' }),
  )
  const actual = await runWithFakeSecretService(spawn, scenario, readWslAuthStoreRecord)
  expect(actual).toStrictEqual({ result, calls })
})
