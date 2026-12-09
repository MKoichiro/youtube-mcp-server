import { describe, expect, it } from 'vitest'

import { readLoggingOptions } from '#src/logging/config'
import { caseRows } from '#test/cases/helpers'
import { loggingConfigSuite } from '#test/cases/unit/logging/config'

const cases = loggingConfigSuite.cases

describe('readLoggingOptions', () => {
  // Pass environment values directly to exercise normalization and fallback rules.
  it.each(
    caseRows(cases.configuredLevel, {
      // Accept a valid level surrounded by whitespace.
      trimmedDebug: [' debug ', 'debug'] as const,
      // Honor an explicit warn level.
      warn: ['warn', 'warn'] as const,
      // Honor an explicit error level.
      error: ['error', 'error'] as const,
      // Honor an explicit info level.
      info: ['info', 'info'] as const,
      // Fall back to info for an unsupported string.
      unsupported: ['invalid', 'info'] as const,
      // Treat uppercase input as unsupported without lowercasing it.
      uppercase: ['DEBUG', 'info'] as const,
      // Fall back to info for whitespace-only input.
      whitespace: ['   ', 'info'] as const,
      // Use info when the level is unset.
      unset: [undefined, 'info'] as const,
    }),
  )('$name', ({ data: [value, expected] }) => {
    const options = readLoggingOptions({ LOG_LEVEL: value })
    expect(options.level).toBe(expected)
  })

  // Surround each key with whitespace to check that the redacted value matches the trimmed key in use.
  it.each(
    caseRows(cases.redactValues, {
      both: {
        env: { YOUTUBE_API_KEY: ' youtube-key ', YOUTUBE_MCP_GEMINI_API_KEY: '\tgemini-key\n' },
        expected: ['youtube-key', 'gemini-key'],
      },
      youtubeOnly: {
        env: { YOUTUBE_API_KEY: ' youtube-key ' },
        expected: ['youtube-key'],
      },
      geminiOnly: {
        env: { YOUTUBE_MCP_GEMINI_API_KEY: '\tgemini-key\n' },
        expected: ['gemini-key'],
      },
      neither: {
        env: {},
        expected: [],
      },
    }),
  )('$name', ({ data: { env, expected } }) => {
    expect(readLoggingOptions(env).redactValues).toEqual(expected)
  })
})
