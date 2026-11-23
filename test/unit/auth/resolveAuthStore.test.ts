import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { failure, success } from '#lib/result/index'
import { resolveAuthStore } from '#src/auth/resolveAuthStore'
import { createWindowsAuthStore } from '#src/auth/windows/createWindowsAuthStore'
import { wslAuthStore } from '#src/auth/wsl/wslAuthStore'
import { caseRows } from '#test/cases/helpers'
import { resolveAuthStoreSuite } from '#test/cases/unit/auth/resolveAuthStore'

vi.mock('#src/auth/windows/createWindowsAuthStore', () => ({ createWindowsAuthStore: vi.fn() }))
vi.mock('#src/auth/wsl/wslAuthStore', () => ({
  wslAuthStore: { readRecord: vi.fn(), withWriteLock: vi.fn() },
}))

const windowsStore = { readRecord: vi.fn(), withWriteLock: vi.fn() }
const originalPlatform = process.platform

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(createWindowsAuthStore).mockReturnValue(windowsStore)
})

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: originalPlatform })
})

it.each(
  caseRows(resolveAuthStoreSuite.cases.platform, {
    windows: { platform: 'win32', expected: success(windowsStore), windowsFactoryCalls: 1 },
    linux: { platform: 'linux', expected: success(wslAuthStore), windowsFactoryCalls: 0 },
    unsupported: { platform: 'darwin', expected: failure('unavailable'), windowsFactoryCalls: 0 },
  }),
)('$name', ({ data: { platform, expected, windowsFactoryCalls } }) => {
  Object.defineProperty(process, 'platform', { value: platform })

  expect(resolveAuthStore()).toStrictEqual(expected)
  expect(createWindowsAuthStore).toHaveBeenCalledTimes(windowsFactoryCalls)
  for (const store of [windowsStore, wslAuthStore]) {
    expect(store.readRecord).not.toHaveBeenCalled()
    expect(store.withWriteLock).not.toHaveBeenCalled()
  }
})
