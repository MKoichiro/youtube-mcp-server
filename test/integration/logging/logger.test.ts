import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { SERVER_INFO } from '#src/serverInfo'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { loggingSuite } from '#test/cases/integration/logging/logger'

// Bound child startup, loading, execution and exit to detect hangs.
const LOGGING_CHILD_TIMEOUT_MS = 15_000
// Allow additional time for termination, output collection and failure reporting.
const LOGGING_TEST_TIMEOUT_MS = LOGGING_CHILD_TIMEOUT_MS + 5_000

const cases = loggingSuite.cases

const fixturesUrl = new URL('../../fixtures/logging/', import.meta.url)

/**
 * Check output and shutdown using Pino and pipes. pauseStderr simulates a stalled reader.
 *
 * @param fixture - Filename relative to the logging fixtures directory.
 * @param options - Optional child arguments and stderr pause switch. Defaults to no arguments and immediate reads.
 * @returns The exit code and captured stdout and stderr after the child closes.
 * @throws Rejects with the captured output if the child fails to start or exceeds its deadline.
 */
const runChild = async (
  fixture: string,
  { args = [], pauseStderr = false }: { args?: readonly string[]; pauseStderr?: boolean } = {},
): Promise<{ code: number | null; stdout: string; stderr: string }> => {
  const fixturePath = fileURLToPath(new URL(fixture, fixturesUrl))
  // Run the TypeScript fixture directly and resolve the application to its TypeScript sources.
  const child = spawn(process.execPath, ['--conditions=development', fixturePath, ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      NODE_OPTIONS: '',
      LOG_LEVEL: 'info',
      YOUTUBE_API_KEY: '',
      YOUTUBE_MCP_GEMINI_API_KEY: '',
    },
  })
  const closed = new Promise<void>((resolve) => child.once('close', () => resolve()))
  let stdout = ''
  let stderr = ''
  let timer: ReturnType<typeof setTimeout> | undefined

  try {
    try {
      return await new Promise<{ code: number | null; stdout: string; stderr: string }>(
        (resolve, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`Logging child did not exit within ${LOGGING_CHILD_TIMEOUT_MS} ms.`))
          }, LOGGING_CHILD_TIMEOUT_MS)
          child.stdout.setEncoding('utf8')
          child.stderr.setEncoding('utf8')
          child.stdout.on('data', (chunk: string) => {
            stdout += chunk
            if (pauseStderr && stdout.includes('responsive\n')) {
              child.stderr.resume()
            }
          })
          child.stderr.on('data', (chunk: string) => {
            stderr += chunk
          })
          if (pauseStderr) {
            child.stderr.pause()
          }
          child.once('error', reject)
          child.once('close', (code) => resolve({ code, stdout, stderr }))
        },
      )
    } finally {
      clearTimeout(timer)
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL')
      }
      // Resume collection of remaining output before awaiting close, even after pausing reads.
      child.stderr.resume()
      await closed
    }
  } catch (cause) {
    // Build the error after cleanup so it includes output received through close.
    const message = cause instanceof Error ? cause.message : String(cause)
    throw new Error(
      `Logging child ${fixture} failed: ${message}\nstdout:\n${stdout}\nstderr:\n${stderr}`,
      { cause },
    )
  }
}

/**
 * Parse the JSON log records emitted by a logging fixture.
 *
 * @param output - Captured newline-delimited log text.
 * @returns Parsed values in output order.
 * @throws A SyntaxError if a line does not contain valid JSON.
 */
const parseRecords = (output: string): unknown[] =>
  output
    .trim()
    .split('\n')
    .map((line): unknown => JSON.parse(line))

// Allow time beyond the child deadline to stop, collect output and report failure.
describe('Pino output', { timeout: LOGGING_TEST_TIMEOUT_MS }, () => {
  // Inspect the child process's destination, level and server information and keep MCP stdout clear.
  it(caseTitle(cases.jsonOutput), async () => {
    const result = await runChild('jsonOutput.ts')
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    const records = parseRecords(result.stderr)
    expect(records).toHaveLength(2)
    expect(records[0]).toMatchObject({
      name: SERVER_INFO.NAME,
      serverVersion: SERVER_INFO.VERSION,
      pid: expect.any(Number) as unknown,
      time: expect.any(Number) as unknown,
      level: 30,
      event: 'tool.completed',
      msg: 'tool.completed',
      logContextId: expect.any(String) as unknown,
      toolName: 'get-video-info',
      outcome: 'success',
      durationMs: 12,
    })
    expect(records[1]).toMatchObject({ event: 'server.stopping', exitCode: 0 })
    expect(records[1]).not.toHaveProperty('logContextId')
    expect(records[1]).not.toHaveProperty('toolName')
  })

  // Create and log an exception in separate functions. Preserve both locations and omit the external cause text.
  it(caseTitle(cases.callsitesAndCauses), async () => {
    const result = await runChild('callsitesAndCauses.ts')
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    const records = parseRecords(result.stderr)
    expect(records).toHaveLength(2)
    expect(records[0]).toMatchObject({
      level: 30,
      event: 'normal.completed',
      msg: 'Processed 3 items.',
      variables: { count: 3 },
      source: {
        file: expect.stringContaining('callsitesAndCauses.ts') as unknown,
        line: expect.any(Number) as unknown,
        column: expect.any(Number) as unknown,
        function: 'normalOrigin',
      },
      stack: expect.stringMatching(/^Log: normal\.completed\n\s+at normalOrigin \(/) as unknown,
    })
    expect(records[1]).toMatchObject({
      level: 50,
      event: 'request.failed',
      msg: 'Request 7 failed.',
      variables: { requestId: 7 },
      source: {
        file: expect.stringContaining('callsitesAndCauses.ts') as unknown,
        function: 'loggingOrigin',
      },
      stack: expect.stringMatching(/^Log: request\.failed\n\s+at loggingOrigin \(/) as unknown,
      error: {
        name: 'YOUTUBE_NETWORK_ERROR',
        code: 3002,
        message: 'Failed to complete the YouTube API request.',
        stack: expect.stringContaining('errorOrigin') as unknown,
        externalCause: { name: 'TypeError', code: 'VENDOR_CONNECT_17' },
      },
    })
    expect(result.stderr).not.toContain('private vendor message')
    expect(result.stderr).not.toContain('causeOrigin')
  })

  // Call all four logger methods to verify that an error's recommended level does not override the chosen level.
  it(caseTitle(cases.explicitMethodLevels), async () => {
    const result = await runChild('explicitMethodLevels.ts')
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    expect(parseRecords(result.stderr)).toEqual([
      expect.objectContaining({ event: 'debug.record', level: 20 }),
      expect.objectContaining({ event: 'info.record', level: 30 }),
      expect.objectContaining({ event: 'warn.record', level: 40 }),
      expect.objectContaining({ event: 'error.record', level: 50 }),
    ])
  })

  // Serialize an AppError and check the locations of its public message, variables and cause summary.
  it(caseTitle(cases.applicationErrorSerialization), async () => {
    const result = await runChild('applicationErrorSerialization.ts')
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    const records = parseRecords(result.stderr)
    expect(records).toEqual([
      expect.objectContaining({
        level: 40,
        event: 'tool.completed',
        outcome: 'failure',
        msg: 'YouTube API returned HTTP 403.',
        variables: { httpStatus: 403 },
        source: expect.objectContaining({
          file: expect.stringContaining('applicationErrorSerialization.ts') as unknown,
        }) as unknown,
        stack: expect.any(String) as unknown,
        error: {
          name: 'YOUTUBE_HTTP_ERROR',
          code: 3003,
          message: 'YouTube API returned HTTP 403.',
          stack: expect.any(String) as unknown,
          externalCause: { name: 'Error', code: 'VENDOR_DENIED' },
        },
      }),
    ])
    expect(records[0]).not.toHaveProperty('errorName')
    expect(records[0]).not.toHaveProperty('errorCode')
    expect(result.stderr).not.toContain('private vendor denial')
  })

  // Pass the same cyclic cause to expected and unexpected failures and verify safe, complete logging.
  it(caseTitle(cases.circularExternalCauses), async () => {
    const result = await runChild('circularExternalCauses.ts')
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    const records = parseRecords(result.stderr)
    expect(records).toHaveLength(2)
    for (const record of records) {
      expect(record).toHaveProperty('error.externalCause', {
        name: 'Error',
        code: 'VENDOR_FAILED',
        cause: { circular: true },
      })
    }
    expect(result.stderr).not.toContain('private external message')
    expect(result.stderr).not.toContain('private response body')
  })

  // Use a key with quotes and backslashes to check valid JSON, redaction and preservation of the original error.
  it(caseTitle(cases.apiKeyMasking), async () => {
    // Include characters requiring JSON escaping and verify that the redacted record is a single JSON line.
    const secret = 'LOGGER_"KEY\\123456'
    const result = await runChild('apiKeyMasking.ts', { args: [secret] })
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    expect(result.stderr).not.toContain(secret)
    expect(result.stderr).not.toContain(JSON.stringify(secret).slice(1, -1))
    expect(parseRecords(result.stderr)).toEqual([
      expect.objectContaining({
        event: 'request.failed',
        msg: 'Failed with [Redacted].',
        variables: { credential: '[Redacted]', nested: { key: '[Redacted]' } },
        error: expect.objectContaining({
          message: 'Failed with [Redacted].',
          stack: expect.stringContaining('Failed with [Redacted].') as unknown,
          externalCause: { name: 'Error', code: '[Redacted]' },
        }) as unknown,
      }),
    ])
  })

  // Run the same scenario with only the Gemini key configured.
  it(caseTitle(cases.geminiApiKeyMasking), async () => {
    const secret = 'GEMINI_"KEY\\654321'
    const result = await runChild('apiKeyMasking.ts', {
      args: [secret, 'YOUTUBE_MCP_GEMINI_API_KEY'],
    })
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    expect(result.stderr).not.toContain(secret)
    expect(result.stderr).not.toContain(JSON.stringify(secret).slice(1, -1))
    expect(parseRecords(result.stderr)).toEqual([
      expect.objectContaining({
        event: 'request.failed',
        msg: 'Failed with [Redacted].',
        variables: { credential: '[Redacted]', nested: { key: '[Redacted]' } },
      }),
    ])
  })

  // Pause child stderr reads and verify independent stdout work continues within the queue limit.
  it(caseTitle(cases.boundedStderrQueue), async () => {
    const result = await runChild('boundedStderrQueue.ts', { pauseStderr: true })
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('responsive\n')
    const records = parseRecords(result.stderr)
    expect(records.length).toBeGreaterThan(0)
    expect(records.length).toBeLessThan(2000)
    expect(Buffer.byteLength(result.stderr)).toBeLessThanOrEqual(256 * 1024)
    expect(result.stderr).toMatch(/\n$/)

    // Verify that accepted records retain their original order and content, including multibyte characters.
    for (const [index, record] of records.entries()) {
      const expectedMessage = '日'.repeat(1000) + index
      expect(record).toMatchObject({ event: expectedMessage, msg: expectedMessage })
    }
  })

  // Write directly to stderr after logger shutdown to verify the shared file descriptor stays open.
  it(caseTitle(cases.sharedStderrLifetime), async () => {
    const result = await runChild('sharedStderrLifetime.ts')
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    expect(result.stderr).toContain('"event":"before"')
    expect(result.stderr).toMatch(/stderr remains open\n$/)
  })

  // Fail an asynchronous write to test the boundary between retryable and terminal errors.
  it.each(
    caseRows(cases.shutdownWriteFailures, {
      eagainRecovered: { code: 'EAGAIN', failures: 3, retained: true },
      ebusyRecovered: { code: 'EBUSY', failures: 3, retained: true },
      retryLimitExceeded: {
        code: 'EAGAIN',
        failures: 4,
        retained: false,
      },
      epipeStopped: { code: 'EPIPE', failures: 1, retained: false },
    }),
  )('$name', async ({ data: { code, failures, retained } }) => {
    const result = await runChild('shutdownWriteFailures.ts', { args: [code, String(failures)] })
    expect(result.code).toBe(0)
    expect(result.stdout).toBe('')
    if (retained) {
      expect(parseRecords(result.stderr)).toEqual([expect.objectContaining({ event: 'pending' })])
    } else {
      expect(result.stderr).toBe('')
    }
  })
})
