import { afterEach, assert, beforeEach, expect, it, vi } from 'vitest'

import { resolveAuthStore } from '#src/auth/store/resolveAuthStore'
import { createWindowsAuthStore } from '#src/auth/store/windows/createWindowsAuthStore'
import { wslAuthStore } from '#src/auth/store/wsl/wslAuthStore'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { caseRows } from '#test/cases/helpers'
import { resolveAuthStoreSuite } from '#test/cases/unit/auth/store/resolveAuthStore'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/auth/store/windows/createWindowsAuthStore', () => ({
  createWindowsAuthStore: vi.fn(),
}))
vi.mock('#src/auth/store/wsl/wslAuthStore', () => ({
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
    windows: { platform: 'win32', expectedStore: windowsStore, windowsFactoryCalls: 1 },
    linux: { platform: 'linux', expectedStore: wslAuthStore, windowsFactoryCalls: 0 },
    unsupported: { platform: 'darwin', expectedStore: null, windowsFactoryCalls: 0 },
  }),
)('$name', ({ data: { platform, expectedStore, windowsFactoryCalls } }) => {
  Object.defineProperty(process, 'platform', { value: platform })

  const result = resolveAuthStore()
  if (expectedStore === null) {
    const error = expectFailureResult(result)
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe(EN.AUTH_STORE_UNAVAILABLE)
    expect(error.code).toBe(3204)
  } else {
    assert(result.ok)
    expect(result.data).toBe(expectedStore)
  }
  expect(createWindowsAuthStore).toHaveBeenCalledTimes(windowsFactoryCalls)
  for (const store of [windowsStore, wslAuthStore]) {
    expect(store.readRecord).not.toHaveBeenCalled()
    expect(store.withWriteLock).not.toHaveBeenCalled()
  }
})
