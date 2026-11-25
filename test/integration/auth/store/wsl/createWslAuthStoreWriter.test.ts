import { open } from 'node:fs/promises'
import { devNull } from 'node:os'

import { expect, it, vi } from 'vitest'

import { createWslAuthStoreWriter } from '#src/auth/store/wsl/createWslAuthStoreWriter'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { caseRows } from '#test/cases/helpers'
import { wslSecretServiceWriteSuite } from '#test/cases/integration/auth/store/wsl/createWslAuthStoreWriter'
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

const item = '/test/item'
const searched = 'SearchItems\n'
const created = searched + 'CreateItem\n'
const updated = searched + 'SetSecret\n'

const unavailable = { name: EN.AUTH_STORE_UNAVAILABLE, code: 3204 } as const

it.skipIf(pythonUnavailable).each(
  caseRows(wslSecretServiceWriteSuite.cases.write, {
    create: { scenario: 'empty', itemPath: null, error: null, calls: created },
    update: { scenario: 'found', itemPath: item, error: null, calls: updated },
    appeared: {
      scenario: 'found',
      itemPath: null,
      error: unavailable,
      calls: searched,
    },
    removed: {
      scenario: 'empty',
      itemPath: item,
      error: unavailable,
      calls: searched,
    },
    replaced: {
      scenario: 'replaced',
      itemPath: item,
      error: unavailable,
      calls: searched,
    },
    duplicate: {
      scenario: 'duplicate',
      itemPath: item,
      error: unavailable,
      calls: searched,
    },
    locked: {
      scenario: 'relocked',
      itemPath: item,
      error: { name: EN.AUTH_STORE_LOCKED, code: 3203 },
      calls: updated,
    },
    prompt: {
      scenario: 'prompt',
      itemPath: null,
      error: unavailable,
      calls: created,
    },
    truncated: {
      scenario: 'truncated',
      itemPath: item,
      error: unavailable,
      calls: '',
    },
  }),
)('$name', async ({ data: { scenario, itemPath, error, calls } }) => {
  await using lock = await open(devNull, 'r')
  const write = createWslAuthStoreWriter({ collectionPath: '/test/collection', itemPath }, lock)
  const actual = await runWithFakeSecretService(spawn, scenario, () => write('{"label":"動画"}'))
  expect(actual.calls).toBe(calls)
  if (error === null) {
    expect(actual.result).toStrictEqual(success(undefined))
  } else {
    expectAuthFailure(actual.result, error.name, error.code)
  }
})
