import { mkdtempDisposable } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { channelSubscriptionsSuite } from '#test/cases/e2e/channelSubscriptions'
import { caseRows } from '#test/cases/helpers'
import {
  other,
  pendingTarget,
  personal,
  target,
  work,
} from '#test/fixtures/channelSubscriptionsGoogle'
import { parseHttpRecords } from '#test/fixtures/httpProcess'
import { YTF } from '#test/fixtures/youtube'
import {
  exerciseChannelFailures,
  exerciseChannelSubscriptions,
  expectChannelRequests,
} from '#test/helpers/exerciseChannelSubscriptions'
import { playlistProtocols, runPlaylistMcpScenario } from '#test/helpers/runPlaylistMcpScenario'

const { cases } = channelSubscriptionsSuite
const protocols = {
  stdioLegacy: { stdio: playlistProtocols.legacy },
  stdioModern: { stdio: playlistProtocols.modern },
  httpLegacy: playlistProtocols.legacy,
  httpModern: playlistProtocols.modern,
}

describe('channels and subscriptions over MCP', () => {
  for (const scenario of [cases.channels, cases.failures]) {
    it.each(caseRows(scenario, protocols))(
      '$name',
      async ({ data: protocol }) => {
        await using directory = await mkdtempDisposable(join(tmpdir(), 'youtube-channels-'))
        const failures = scenario === cases.failures
        const privateValues = [
          personal,
          work,
          target,
          other,
          pendingTarget,
          YTF.API_KEY.DUMMY,
          'playlist-test-access',
          'playlist-test-write',
          'fixture-',
        ]
        const stderr = await runPlaylistMcpScenario(
          protocol,
          directory.path,
          async (client, recordPath) => {
            if (failures) {
              await exerciseChannelFailures(client, recordPath)
            } else {
              const cursor = await exerciseChannelSubscriptions(client, recordPath)
              privateValues.push(cursor)
            }
          },
          'channelSubscriptions',
        )
        await expectChannelRequests(join(directory.path, 'requests.jsonl'), failures)
        const completed = parseHttpRecords(stderr).filter(({ event }) => event === 'tool.completed')
        expect(completed.length).toBeGreaterThan(0)
        expect(completed.filter(({ outcome }) => outcome === 'cancelled')).toHaveLength(
          failures ? 2 : 0,
        )
        for (const value of privateValues) {
          expect(stderr).not.toContain(value)
        }
      },
      45000,
    )
  }
})
