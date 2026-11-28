import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { updateAuthStoreState } from '#src/auth/store/updateAuthStoreState'
import { findWslAuthStoreItem } from '#src/auth/store/wsl/findWslAuthStoreItem'
import { wslAuthStore } from '#src/auth/store/wsl/wslAuthStore'
import { success } from '#src/result/index'
import { caseTitle } from '#test/cases/helpers'
import { wslAuthStoreSuite } from '#test/cases/integration/auth/store/wsl/wslAuthStore'

import { pythonUnavailable, type SpawnSecretService } from './runWithFakeSecretService.ts'

const { spawn } = vi.hoisted(() => ({ spawn: vi.fn<SpawnSecretService>() }))
vi.mock('node:child_process', async (original) => ({
  ...(await original<typeof import('node:child_process')>()),
  spawn,
}))
vi.mock('#src/auth/store/wsl/findWslAuthStoreItem', async (original) => ({
  ...(await original<typeof import('#src/auth/store/wsl/findWslAuthStoreItem')>()),
  findWslAuthStoreItem: vi.fn(),
}))
let testHome: string
vi.mock('node:os', async (original) => {
  const os = await original<typeof import('node:os')>()
  return { ...os, userInfo: () => ({ ...os.userInfo(), homedir: testHome }) }
})

const native = await vi.importActual<typeof import('node:child_process')>('node:child_process')
const fixture = fileURLToPath(new URL('./fakeSecretService.py', import.meta.url))
/**
 * Append a registration through the WSL store lock.
 *
 * @param channelId - ID of the channel to register.
 * @returns Success after validation and persistence, or a store failure.
 * @throws If the existing record is already revoking.
 */
const appendChannel = (channelId: string) =>
  updateAuthStoreState(wslAuthStore.withWriteLock, (current) => {
    if (current?.status === 'revoking') {
      throw new Error('Unexpected state during registration')
    }
    return success({
      version: 1,
      status: 'ready',
      clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
      channels: [
        ...(current?.channels ?? []),
        { channelId, displayName: null, refreshToken: 'example-token' },
      ],
      activeChannelId: current?.activeChannelId ?? channelId,
    } as const)
  })

describe.skipIf(pythonUnavailable || !existsSync('/usr/bin/flock'))('WSL auth store', () => {
  beforeEach(async () => {
    testHome = await mkdtemp(join(tmpdir(), 'youtube-mcp-auth-store-'))
  })
  afterEach(async () => {
    await rm(testHome, { recursive: true, force: true })
  })

  it(caseTitle(wslAuthStoreSuite.cases.concurrent), async () => {
    const record = join(testHome, 'record')
    const lock = join(testHome, '.local', 'state', 'youtube-mcp-server', 'auth-write-lock')
    vi.mocked(findWslAuthStoreItem).mockImplementation(() =>
      Promise.resolve(
        success({
          collectionPath: '/test/collection',
          itemPath: existsSync(record) ? '/test/item' : null,
        }),
      ),
    )
    spawn.mockImplementation((path, args, options) => {
      if (path === '/usr/bin/flock') {
        return native.spawn(path, args, options)
      }
      assert(path === '/usr/bin/python3')
      const command = args.indexOf('-c')
      assert(command >= 0)
      return native.spawn(
        path,
        [...args.slice(0, command), fixture, 'store', ...args.slice(command + 1), record, lock],
        options,
      )
    })

    expect(await Promise.all([appendChannel('first'), appendChannel('second')])).toStrictEqual([
      success(undefined),
      success(undefined),
    ])
    const stored = await readAuthStoreState(wslAuthStore.readRecord)
    assert(stored.ok && stored.data?.status === 'ready')
    expect(stored.data.activeChannelId).toBe(stored.data.channels[0]?.channelId)
    expect(stored.data.channels.map(({ channelId }) => channelId).sort()).toStrictEqual([
      'first',
      'second',
    ])
    // Each of the two updates and the final ordinary read must search for the destination once.
    expect(findWslAuthStoreItem).toHaveBeenCalledTimes(3)
  })
})
