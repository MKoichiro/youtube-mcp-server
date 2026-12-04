import { existsSync } from 'node:fs'

import type { Client } from '@modelcontextprotocol/client'
import { expect } from 'vitest'

import { pendingChannelId } from '#test/fixtures/pendingChannelPlaylistPage'

/**
 * Cancel a built server's public playlist call after the Google SDK starts its request.
 *
 * @param client - Connected MCP client whose transport is under test.
 * @param recordPath - Temporary record path shared with this client's Google fixture.
 * @returns After the client rejects the call and the child observes the upstream fetch abort.
 */
export const expectPlaylistManagementCancellation = async (client: Client, recordPath: string) => {
  const controller = new AbortController()
  const call = client.callTool(
    { name: 'list-channel-playlists', arguments: { channel: pendingChannelId } },
    { signal: controller.signal, timeout: 15_000 },
  )
  const outcome = call.then(
    () => 'completed',
    () => 'rejected',
  )

  try {
    await expect.poll(() => existsSync(recordPath + '.started'), { timeout: 8_000 }).toBe(true)
    controller.abort()
    await expect(outcome).resolves.toBe('rejected')
    await expect.poll(() => existsSync(recordPath + '.aborted'), { timeout: 8_000 }).toBe(true)
  } finally {
    controller.abort()
  }
}
