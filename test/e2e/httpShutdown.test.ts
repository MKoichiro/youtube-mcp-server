import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { describe, expect, it } from 'vitest'

import { httpShutdownSuite } from '#test/cases/e2e/httpShutdown'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseHttpRecords, startHttpProcess } from '#test/fixtures/httpProcess'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

const cases = httpShutdownSuite.cases
const toolCall = {
  name: 'get-video-info',
  arguments: { videos: [{ video: YTF.VIDEO_ID.DEFAULT }] },
}

// Give network arrival and disconnection their own timeouts, independent of production deadlines.
const REQUEST_START_TIMEOUT_MS = 5_000
const REQUEST_CLOSE_TIMEOUT_MS = 5_000
// Allow the client request to stay active until the server has received it.
const TOOL_CALL_TIMEOUT_MS = 15_000
// Bound the entire test, including startup, connection, request arrival, shutdown and cleanup.
const SDK_CANCELLATION_TEST_TIMEOUT_MS = 60_000

type ToolCallResult = Awaited<ReturnType<Client['callTool']>>
type ToolCallOutcome = PromiseSettledResult<ToolCallResult>

/**
 * Handle shutdown rejections while preserving earlier failures for diagnostics.
 *
 * @param client - Connected MCP client that sends the tool request.
 * @returns Resolves with the response or rejection reason tagged with its settlement status.
 */
const callPendingTool = (client: Client): Promise<ToolCallOutcome> =>
  client.callTool(toolCall, { timeout: TOOL_CALL_TIMEOUT_MS }).then(
    (value): ToolCallOutcome => ({ status: 'fulfilled', value }),
    (reason: unknown): ToolCallOutcome => ({ status: 'rejected', reason }),
  )

describe('HTTP server shutdown', { timeout: 20_000 }, () => {
  // Exercise normal signal termination and preservation of an existing exit code through the CLI.
  it.each(
    caseRows(cases.signals, {
      sigint: { signal: 'SIGINT', reason: 'SIGINT', code: 130, exitCode: undefined },
      sigterm: { signal: 'SIGTERM', reason: 'SIGTERM', code: 143, exitCode: undefined },
      existingCode: { signal: 'SIGTERM', reason: 'SIGTERM', code: 23, exitCode: 23 },
    } as const),
  )('$name', async ({ data: { signal, reason, code, exitCode } }) => {
    const server = startHttpProcess(exitCode === undefined ? {} : { exitCode })
    try {
      await server.endpoint()
      await server.waitForRecords('server.started', 1)
      server.child.kill(signal)
      expect(await server.waitForExit()).toEqual({ code, signal: null })
      expect(server.stdout).toBe('')
      expect(server.stderr.endsWith('\n')).toBe(true)
      expect(
        parseHttpRecords(server.stderr).filter((record) => record.event === 'server.stopping'),
      ).toEqual([expect.objectContaining({ reason, exitCode: code })])
    } finally {
      await server.dispose()
    }
  })

  // Observe the SDK connection closing before the fixture's own close call.
  it(
    caseTitle(cases.realSdkCancellation),
    async () => {
      let requestStarted = false
      let requestClosed = false
      const youtubeServer = await createYoutubeHttpServer((_request, response) => {
        requestStarted = true
        response.once('close', () => {
          requestClosed = true
        })
      })
      const server = startHttpProcess({ mode: 'youtube', rootUrl: youtubeServer.rootUrl })
      const client = new Client({ name: 'http-cancel-e2e', version: '1.0.0' })
      try {
        await client.connect(new StreamableHTTPClientTransport(await server.endpoint()), {
          timeout: 15_000,
        })
        const observed: { outcome?: ToolCallOutcome } = {}
        const pending = callPendingTool(client).then((outcome) => {
          observed.outcome = outcome
          return outcome
        })
        try {
          await expect
            .poll(() => requestStarted || observed.outcome !== undefined, {
              timeout: REQUEST_START_TIMEOUT_MS,
            })
            .toBe(true)
        } catch (cause) {
          throw new Error(
            'No upstream request or tool result before the deadline.\n' + server.stderr,
            {
              cause,
            },
          )
        }
        const outcome = observed.outcome
        if (outcome !== undefined) {
          throw new Error('The tool settled before SIGTERM.\n' + server.stderr, {
            cause: outcome.status === 'rejected' ? outcome.reason : outcome.value,
          })
        }
        server.child.kill('SIGTERM')
        expect(await server.waitForExit()).toEqual({ code: 143, signal: null })
        await expect.poll(() => requestClosed, { timeout: REQUEST_CLOSE_TIMEOUT_MS }).toBe(true)
        expect(youtubeServer.requests).toHaveLength(1)
        expect(server.stdout).toBe('')
        const records = parseHttpRecords(server.stderr)
        const stoppingIndex = records.findIndex((record) => record.event === 'server.stopping')
        const apiIndex = records.findIndex((record) => record.event === 'youtube.request.completed')
        const toolIndex = records.findIndex((record) => record.event === 'tool.completed')
        expect(apiIndex).toBeGreaterThan(stoppingIndex)
        expect(toolIndex).toBeGreaterThan(apiIndex)
        expect(records[apiIndex]).toMatchObject({ outcome: 'cancelled' })
        expect(records[toolIndex]).toMatchObject({ outcome: 'cancelled' })

        // After verifying the server, close the connection and settle the client's pending response.
        await client.close()
        await pending
      } finally {
        try {
          await client.close()
        } finally {
          await server.dispose()
          await youtubeServer.close()
        }
      }
    },
    SDK_CANCELLATION_TEST_TIMEOUT_MS,
  )

  // Use separate IPC events for cancellation and release of each dependency to avoid fixed sleeps.
  it(caseTitle(cases.waitsForAllTools), async () => {
    const server = startHttpProcess({ mode: 'controlled' })
    const client = new Client({ name: 'http-drain-e2e', version: '1.0.0' })
    try {
      await client.connect(new StreamableHTTPClientTransport(await server.endpoint()), {
        timeout: 15_000,
      })
      const pending = Promise.all([callPendingTool(client), callPendingTool(client)])
      await server.waitForMessages('sdk-started', 2)
      server.child.kill('SIGTERM')
      await server.waitForMessages('sdk-aborted', 2)
      expect(server.exited).toBe(false)
      expect(
        parseHttpRecords(server.stderr).filter((record) => record.event === 'tool.completed'),
      ).toEqual([])

      server.child.kill('SIGINT')
      expect(await server.waitForMessages('signal')).toEqual([{ type: 'signal', signal: 'SIGINT' }])
      server.child.send({ type: 'release', request: 1 })
      await server.waitForRecords('tool.completed', 1)
      expect(server.exited).toBe(false)
      server.child.send({ type: 'release', request: 2 })
      expect(await server.waitForExit()).toEqual({ code: 143, signal: null })

      const records = parseHttpRecords(server.stderr)
      expect(records.filter((record) => record.event === 'server.stopping')).toEqual([
        expect.objectContaining({ reason: 'SIGTERM', exitCode: 143 }),
      ])
      const api = records.filter((record) => record.event === 'youtube.request.completed')
      const tools = records.filter((record) => record.event === 'tool.completed')
      expect(api).toHaveLength(2)
      expect(tools).toHaveLength(2)
      expect(new Set(tools.map((record) => record.logContextId)).size).toBe(2)
      for (const tool of tools) {
        expect(tool).toMatchObject({ outcome: 'cancelled' })
        expect(api.find((record) => record.logContextId === tool.logContextId)).toMatchObject({
          outcome: 'cancelled',
        })
      }
      expect(server.stdout).toBe('')

      // After verifying the server, close the connection and settle the client's pending response.
      await client.close()
      await pending
    } finally {
      try {
        await client.close()
      } finally {
        await server.dispose()
      }
    }
  })

  // Verify the common deadline stops waiting when a dependency ignores cancellation and remains pending.
  it(caseTitle(cases.forcedDeadline), async () => {
    const server = startHttpProcess({ mode: 'stalled' })
    const client = new Client({ name: 'http-deadline-e2e', version: '1.0.0' })
    try {
      await client.connect(new StreamableHTTPClientTransport(await server.endpoint()), {
        timeout: 15_000,
      })
      const pending = callPendingTool(client)
      await server.waitForMessages('sdk-started')
      const stoppedAt = performance.now()
      server.child.kill('SIGTERM')
      expect(await server.waitForExit()).toEqual({ code: 143, signal: null })
      const elapsedMs = performance.now() - stoppedAt
      expect(elapsedMs).toBeGreaterThanOrEqual(900)
      expect(elapsedMs).toBeLessThan(3_000)
      const records = parseHttpRecords(server.stderr)
      expect(records.filter((record) => record.event === 'server.stopping')).toHaveLength(1)
      expect(records.filter((record) => record.event === 'tool.completed')).toEqual([])
      expect(records.filter((record) => record.event === 'youtube.request.completed')).toEqual([])
      expect(server.stdout).toBe('')

      // After verifying the server, close the connection and settle the client's pending response.
      await client.close()
      await pending
    } finally {
      try {
        await client.close()
      } finally {
        await server.dispose()
      }
    }
  })
})
