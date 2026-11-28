import { registerHooks } from 'node:module'

import type { AuthStore } from '#src/auth/store/authStore'
import { type AuthStoreState, authStoreStateSchema } from '#src/auth/store/authStoreState'
import { success } from '#src/result/index'

// Redirect the built CLI's platform store to an in-memory record in this child process.
const realStoreUrl = import.meta.resolve('#src/auth/store/resolveAuthStore')
registerHooks({
  /**
   * Resolve modules normally and substitute this fixture for the platform store.
   *
   * @param specifier - Import specifier requested by the child.
   * @param context - Node.js module resolution context.
   * @param nextResolve - Next resolver in the hook chain.
   * @returns The fixture URL for the store or the original resolution.
   * @throws Propagates a resolution error from the next hook.
   */
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(specifier, context)
    return resolved.url === realStoreUrl ? { url: import.meta.url, shortCircuit: true } : resolved
  },
})

const ready = {
  version: 1,
  status: 'ready',
  clientConfig: { clientId: 'example-id', clientSecret: 'fixture-secret' },
  activeChannelId: 'channel-a',
  channels: [
    { channelId: 'channel-a', displayName: 'Shared', refreshToken: 'fixture-token-a' },
    { channelId: 'channel-b', displayName: 'Shared', refreshToken: 'fixture-token-b' },
  ],
} satisfies AuthStoreState

let record = process.env.AUTH_CLI_TEST_CHANNELS === 'ready' ? JSON.stringify(ready) : null
const store: AuthStore = {
  /** @returns The current in-memory record, or a successful `null` before registration. */
  readRecord: () => Promise.resolve(success(record)),
  /**
   * Run one store operation against the child's in-memory record.
   *
   * @param operation - Receives the fixture reader and writer.
   * @returns The result of the supplied operation.
   * @throws Propagates an exception from the operation or an invalid record.
   */
  withWriteLock: (operation) =>
    operation(store.readRecord, (value) => {
      record = value
      const { activeChannelId } = authStoreStateSchema.parse(JSON.parse(value))
      process.send?.({ activeChannelId })
      return Promise.resolve(success(undefined))
    }),
}

/**
 * Substitute the child process's authorization store during CLI tests.
 *
 * @returns A success result containing the in-memory store.
 */
export const resolveAuthStore = () => success(store)
