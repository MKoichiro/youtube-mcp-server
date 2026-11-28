import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { acquireWslAuthStoreWriteLock } from '#src/auth/store/wsl/acquireWslAuthStoreWriteLock'
import { caseTitle } from '#test/cases/helpers'
import { wslAuthStoreLockSuite } from '#test/cases/integration/auth/store/wsl/acquireWslAuthStoreWriteLock'

let testHome: string
vi.mock('node:os', async (original) => {
  const os = await original<typeof import('node:os')>()
  return { ...os, userInfo: () => ({ ...os.userInfo(), homedir: testHome }) }
})

const cases = wslAuthStoreLockSuite.cases
const conflictCode = 73

/**
 * Try to claim the same directory lock from a second process without waiting.
 *
 * @returns The flock exit status, or `null` when the child has no exit code.
 */
const probe = () =>
  spawnSync('/usr/bin/flock', [
    '-n',
    '--conflict-exit-code',
    String(conflictCode),
    join(testHome, '.local', 'state', 'youtube-mcp-server', 'auth-write-lock'),
    '/usr/bin/true',
  ]).status

describe.skipIf(process.platform !== 'linux' || !existsSync('/usr/bin/flock'))(
  'WSL auth store write lock',
  () => {
    beforeEach(async () => {
      testHome = await mkdtemp(join(tmpdir(), 'youtube-mcp-lock-'))
    })
    afterEach(async () => {
      await rm(testHome, { recursive: true, force: true })
    })

    it(caseTitle(cases.exclusive), async () => {
      {
        const result = await acquireWslAuthStoreWriteLock()
        assert(result.ok)
        await using lock = result.data
        expect(lock.fd).toBeGreaterThanOrEqual(0)
        expect(probe()).toBe(conflictCode)
      }
      expect(probe()).toBe(0)
    })

    it(caseTitle(cases.inherited), async () => {
      const result = await acquireWslAuthStoreWriteLock()
      assert(result.ok)
      await using lock = result.data
      const child = spawn(process.execPath, ['-e', 'process.stdin.resume()'], {
        stdio: ['pipe', 'ignore', 'ignore', lock.fd],
      })
      const closed = new Promise<void>((resolve) => child.once('close', () => resolve()))

      try {
        await once(child, 'spawn')
        await lock.close()
        expect(probe()).toBe(conflictCode)
      } finally {
        child.stdin?.end()
        await closed
      }
      expect(probe()).toBe(0)
    })
  },
)
