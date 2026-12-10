import { fileURLToPath } from 'node:url'

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { expect } from 'vitest'

import {
  createGeminiHttpServer,
  type GeminiHttpHandler,
  type GeminiHttpServer,
} from '#test/fixtures/geminiHttpServer'
import { startHttpProcess } from '#test/fixtures/httpProcess'
import { YTF } from '#test/fixtures/youtube'
import type { YoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { createYoutubeVideoHttpServer } from '#test/fixtures/youtubeVideoHttpServer'

const stdioServer = fileURLToPath(new URL('../fixtures/startStdioServer.ts', import.meta.url))
const requestOptions = { timeout: 15_000 }
const identity = { name: 'analysis-e2e-client', version: '1.0.0' }

/** Transports of the analyze-video scenarios: stdio, or the HTTP protocol version to negotiate. */
export const analysisTransports = {
  stdio: 'stdio',
  legacy: '2025-11-25',
  modern: '2026-07-28',
} as const

/**
 * One of the {@link analysisTransports} values.
 *
 * @inline
 */
export type AnalysisTransport = (typeof analysisTransports)[keyof typeof analysisTransports]

/** Gemini settings that the scenarios give to the server process. */
export const GEMINI_E2E = {
  /** Synthetic key that the server sends to the Gemini fixture in x-goog-api-key. */
  API_KEY: 'e2e-gemini-api-key',
  /** Model that the server sends in place of the default model. */
  MODEL: 'e2e-gemini-model',
} as const

/** Gemini fixture behavior and Gemini settings of one scenario. */
export type AnalysisScenarioOptions = {
  /** Responds to each analysis request that reaches the Gemini fixture. */
  readonly respond: GeminiHttpHandler
  /**
   * Whether the server receives the {@link GEMINI_E2E} key and model. Defaults to true. When false,
   * the server starts without a Gemini API key but still receives the Gemini fixture's URL.
   */
  readonly geminiConfigured?: boolean
}

/** Connections and fixtures available while a scenario runs. */
export type AnalysisScenarioContext = {
  /** Client connected to the server process. */
  readonly client: Client
  /** Gemini fixture that receives the server's analysis requests. */
  readonly gemini: GeminiHttpServer
  /** YouTube fixture that serves the video metadata. */
  readonly youtube: YoutubeHttpServer
  /**
   * Reads the server's log output received so far, while the server is still running.
   *
   * @returns Newline-delimited JSON log records. The last line may still be incomplete.
   */
  readonly readLogs: () => string
}

/**
 * Connects a client to a server process with the scenario's Gemini settings and runs the scenario.
 *
 * @param transport - Stdio, or the HTTP protocol version to negotiate. 2025-11-25 keeps a session and
 * 2026-07-28 runs without one.
 * @param fixtures - Started YouTube and Gemini fixtures for the server's clients.
 * @param geminiConfigured - Whether the server receives the {@link GEMINI_E2E} key and model.
 * @param exercise - Calls and assertions to run while the client is connected.
 * @returns The server's log output after the client has disconnected and the server has stopped.
 * @throws Rejects if the server cannot start, the connection fails or exercise rejects.
 */
const runWithServer = async (
  transport: AnalysisTransport,
  fixtures: Pick<AnalysisScenarioContext, 'gemini' | 'youtube'>,
  geminiConfigured: boolean,
  exercise: (context: AnalysisScenarioContext) => Promise<void>,
): Promise<string> => {
  const { gemini, youtube } = fixtures
  if (transport === 'stdio') {
    const client = new Client(identity)
    const stdio = new StdioClientTransport({
      command: process.execPath,
      args: ['--enable-source-maps', stdioServer, youtube.rootUrl, gemini.baseUrl],
      // The child receives only these variables and the SDK's default environment.
      env: {
        LOG_LEVEL: 'debug',
        YOUTUBE_API_KEY: YTF.API_KEY.DUMMY,
        ...(geminiConfigured
          ? {
              YOUTUBE_MCP_GEMINI_API_KEY: GEMINI_E2E.API_KEY,
              YOUTUBE_MCP_GEMINI_MODEL: GEMINI_E2E.MODEL,
            }
          : {}),
      },
      stderr: 'pipe',
    })
    let stderr = ''
    stdio.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    try {
      await client.connect(stdio, requestOptions)
      await exercise({ client, gemini, youtube, readLogs: () => stderr })
    } finally {
      try {
        await client.close()
      } finally {
        await stdio.close()
      }
    }
    return stderr
  }

  const server = startHttpProcess({
    mode: 'youtube',
    rootUrl: youtube.rootUrl,
    geminiBaseUrl: gemini.baseUrl,
    ...(geminiConfigured
      ? { geminiApiKey: GEMINI_E2E.API_KEY, geminiModel: GEMINI_E2E.MODEL }
      : {}),
  })
  const client = new Client(identity, {
    versionNegotiation: { mode: transport === '2025-11-25' ? 'legacy' : { pin: transport } },
  })
  try {
    const http = new StreamableHTTPClientTransport(await server.endpoint())
    await client.connect(http, requestOptions)
    // Confirm the protocol version and whether the server keeps a session for it.
    expect(client.getNegotiatedProtocolVersion()).toBe(transport)
    expect(http.sessionId === undefined).toBe(transport === '2026-07-28')
    await exercise({ client, gemini, youtube, readLogs: () => server.stderr })
  } finally {
    try {
      await client.close()
    } finally {
      await server.dispose()
    }
  }
  return server.stderr
}

/**
 * Runs an analyze-video scenario against the built server with local YouTube and Gemini fixtures.
 *
 * @remarks
 * The test process owns both fixtures. Stdio starts `startStdioServer.ts`, and HTTP starts the youtube mode
 * of `httpBootstrap.ts`. Both run the built startup function with clients that send requests to the fixtures,
 * so a scenario never reaches YouTube or Gemini.
 *
 * @param transport - Stdio, or the HTTP protocol version to negotiate. 2025-11-25 keeps a session and
 * 2026-07-28 runs without one.
 * @param options - Gemini fixture responses and whether the server has a Gemini API key.
 * @param exercise - Calls and assertions to run while the client is connected.
 * @returns The server's log output after the client has disconnected and the server has stopped.
 * @throws Rejects if a fixture or the server cannot start, the connection fails or exercise rejects.
 */
export const runAnalyzeVideoScenario = async (
  transport: AnalysisTransport,
  { respond, geminiConfigured = true }: AnalysisScenarioOptions,
  exercise: (context: AnalysisScenarioContext) => Promise<void>,
): Promise<string> => {
  const youtube = await createYoutubeVideoHttpServer()
  try {
    const gemini = await createGeminiHttpServer(respond)
    try {
      return await runWithServer(transport, { gemini, youtube }, geminiConfigured, exercise)
    } finally {
      await gemini.close()
    }
  } finally {
    await youtube.close()
  }
}
