import { open } from 'node:fs/promises'
import { devNull } from 'node:os'

import { expect, it, vi } from 'vitest'

import { failure, success } from '#lib/result/index'
import { createWslAuthStoreWriter } from '#src/auth/wsl/createWslAuthStoreWriter'
import { caseRows } from '#test/cases/helpers'
import { wslSecretServiceWriteSuite } from '#test/cases/integration/auth/wsl/createWslAuthStoreWriter'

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

const item = '/test/item'
const searched = 'SearchItems\n'
const created = searched + 'CreateItem\n'
const updated = searched + 'SetSecret\n'

it.skipIf(pythonUnavailable).each(
  caseRows(wslSecretServiceWriteSuite.cases.write, {
    create: { scenario: 'empty', itemPath: null, result: success(undefined), calls: created },
    update: { scenario: 'found', itemPath: item, result: success(undefined), calls: updated },
    appeared: {
      scenario: 'found',
      itemPath: null,
      result: failure('unavailable'),
      calls: searched,
    },
    removed: { scenario: 'empty', itemPath: item, result: failure('unavailable'), calls: searched },
    replaced: {
      scenario: 'replaced',
      itemPath: item,
      result: failure('unavailable'),
      calls: searched,
    },
    duplicate: {
      scenario: 'duplicate',
      itemPath: item,
      result: failure('unavailable'),
      calls: searched,
    },
    locked: { scenario: 'relocked', itemPath: item, result: failure('locked'), calls: updated },
    prompt: { scenario: 'prompt', itemPath: null, result: failure('unavailable'), calls: created },
    truncated: { scenario: 'truncated', itemPath: item, result: failure('unavailable'), calls: '' },
  }),
)('$name', async ({ data: { scenario, itemPath, result, calls } }) => {
  await using lock = await open(devNull, 'r')
  const write = createWslAuthStoreWriter({ collectionPath: '/test/collection', itemPath }, lock)
  const actual = await runWithFakeSecretService(spawn, scenario, () => write('{"label":"動画"}'))
  expect(actual).toStrictEqual({ result, calls })
})
