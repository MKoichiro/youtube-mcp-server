import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { expect } from 'vitest'

import { type PlaylistTestScenario, startHttpProcess } from '#test/fixtures/httpProcess'
import { YTF } from '#test/fixtures/youtube'

const entrypoint = fileURLToPath(new URL('../../dist/src/index.js', import.meta.url))
const requestOptions = { timeout: 15_000 }

export const playlistProtocols = {
  stdio: 'stdio',
  legacy: '2025-11-25',
  modern: '2026-07-28',
} as const

/**
 * Run a client scenario against the built server and its process-local Google fixture.
 *
 * @param protocol - Stdio or the HTTP protocol version to negotiate.
 * @param directory - Private temporary directory for credentials and request history.
 * @param exercise - Calls and assertions to run while the client is connected.
 * @param scenario - Additional Google responses needed for the selected tools.
 * @returns The child process diagnostics after disconnecting and stopping the server.
 */
export const runPlaylistMcpScenario = async (
  protocol: (typeof playlistProtocols)[keyof typeof playlistProtocols],
  directory: string,
  exercise: (client: Client, recordPath: string, requestsPath: string) => Promise<void>,
  scenario?: PlaylistTestScenario,
): Promise<string> => {
  const recordPath = join(directory, 'record.json')
  const requestsPath = join(directory, 'requests.jsonl')
  const identity = { name: 'management-client', version: '1.0.0' }
  if (protocol === 'stdio') {
    const client = new Client(identity)
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [
        '--enable-source-maps',
        '--import',
        new URL('../fixtures/playlistGoogle.ts', import.meta.url).href,
        entrypoint,
      ],
      env: {
        LOG_LEVEL: 'debug',
        YOUTUBE_API_KEY: YTF.API_KEY.DUMMY,
        PLAYLIST_TEST_RECORD: recordPath,
        PLAYLIST_TEST_REQUESTS: requestsPath,
        ...(scenario === undefined ? {} : { PLAYLIST_TEST_SCENARIO: scenario }),
      },
      stderr: 'pipe',
    })
    let stderr = ''
    transport.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    try {
      await client.connect(transport, requestOptions)
      await exercise(client, recordPath, requestsPath)
    } finally {
      try {
        await client.close()
      } finally {
        await transport.close()
      }
    }
    return stderr
  }

  const server = startHttpProcess({
    playlistRecordPath: recordPath,
    playlistRequestsPath: requestsPath,
    playlistScenario: scenario,
  })
  const client = new Client(identity, {
    versionNegotiation: { mode: protocol === '2025-11-25' ? 'legacy' : { pin: protocol } },
  })
  try {
    await client.connect(new StreamableHTTPClientTransport(await server.endpoint()), requestOptions)
    // Inspect all POSTs after negotiation, including tools/list and tools/call.
    await writeFile(requestsPath + '.protocol', '')
    await exercise(client, recordPath, requestsPath)
    const versions = (await readFile(requestsPath + '.protocol', 'utf8')).trimEnd().split('\n')
    expect(new Set(versions)).toStrictEqual(new Set([protocol]))
  } finally {
    try {
      await client.close()
      if (scenario === 'movePlaylistItem' || scenario === 'commentWrites') {
        // Let any pending writes finish before the test inspects the final request history.
        server.child.kill('SIGTERM')
        expect(await server.waitForExit()).toEqual({ code: 143, signal: null })
      }
    } finally {
      await server.dispose()
    }
  }
  return server.stderr
}
