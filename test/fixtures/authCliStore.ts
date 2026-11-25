import { registerHooks } from 'node:module'

import type { AuthStore } from '#src/auth/store/authStore'
import { type AuthStoreState, authStoreStateSchema } from '#src/auth/store/authStoreState'
import { success } from '#src/result/index'

// ビルド済み CLI が選ぶ OS 保管庫だけを，この子プロセス内の記録に置き換える．
const realStoreUrl = import.meta.resolve('#src/auth/store/resolveAuthStore')
registerHooks({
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
  readRecord: () => Promise.resolve(success(record)),
  withWriteLock: (operation) =>
    operation(store.readRecord, (value) => {
      record = value
      const { activeChannelId } = authStoreStateSchema.parse(JSON.parse(value))
      process.send?.({ activeChannelId })
      return Promise.resolve(success(undefined))
    }),
}

export const resolveAuthStore = () => success(store)
