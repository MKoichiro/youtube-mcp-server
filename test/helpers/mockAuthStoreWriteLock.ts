import { vi } from 'vitest'

import type { WithAuthStoreWriteLock } from '#src/auth/store/authStore'

/**
 * Track lock calls with Vitest while preserving each operation's generic success type.
 *
 * @param implementation - Lock implementation invoked by the spy.
 * @returns A separately tracked mock that tests can inspect or replace.
 */
export const mockAuthStoreWriteLock = (implementation: WithAuthStoreWriteLock) => {
  // Track calls separately even if the supplied implementation is already a mock.
  const holder: { withWriteLock: WithAuthStoreWriteLock } = {
    /**
     * Delegate the operation to the supplied lock.
     *
     * @param operation - Operation to run while the lock is held.
     * @returns The result of the supplied implementation.
     * @throws Propagates an exception from the implementation.
     */
    withWriteLock: (operation) => implementation(operation),
  }
  vi.spyOn(holder, 'withWriteLock').mockImplementation(implementation)
  return vi.mocked(holder.withWriteLock)
}
