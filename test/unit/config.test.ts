import { describe, expect, it } from 'vitest'

import { readHttpConfig, readStdioConfig } from '#src/config'
import { AppError, ERROR_NAMES as EN, type ErrorName, type ErrorParams } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { configSuite } from '#test/cases/unit/config'

const cases = configSuite.cases
const apiKey = 'test-api-key'
const geminiApiKey = 'test-gemini-api-key'

// Check documented configuration defaults against values independent of production code.
const defaultHttp = {
  port: 3000,
  allowedHostnames: ['localhost', '127.0.0.1', '[::1]'],
  allowedOriginHostnames: ['localhost', '127.0.0.1', '[::1]'],
}
const defaultGeminiModel = 'gemini-3.5-flash-lite'

/**
 * Runs the configuration reader for the transport under test.
 * Select the appropriate reader when testing the same validation on different transports.
 *
 * @param transport - Transport whose startup settings are being validated.
 * @param env - Environment supplied to the reader.
 * @returns The transport configuration or its validation failure.
 */
const readConfigFor = (transport: 'stdio' | 'http', env: NodeJS.ProcessEnv) =>
  transport === 'http' ? readHttpConfig(env) : readStdioConfig(env)

/**
 * Checks the category, code, parameters, and public diagnostics of a configuration failure.
 *
 * @param result - Result returned by the configuration reader.
 * @param name - Expected error category.
 * @param code - Expected public error number.
 * @param params - Expected diagnostic parameters.
 * @returns No value.
 * @throws An error if the result succeeds or the error differs from the expected configuration failure.
 */
const expectConfigError = (
  result: Result<unknown>,
  name: ErrorName,
  code: number,
  params: ErrorParams['CONFIG_INVALID_HTTP_CONFIG'] | Record<string, never>,
) => {
  expect(result.ok).toBe(false)
  if (result.ok) {
    throw new Error('Expected a configuration failure')
  }

  expect(result.error).toBeInstanceOf(AppError)
  expect(result.error).toMatchObject({ name, code, level: 'error' })
  expect(result.error.params).toEqual(params)
  // Keep configuration values and URL parsing exceptions out of the diagnostic cause.
  expect(result.error.cause).toBeUndefined()
}

describe('readStdioConfig and readHttpConfig', () => {
  it.each(
    caseRows(cases.missingApiKey, {
      stdioUnset: { transport: 'stdio', value: undefined },
      stdioEmpty: { transport: 'stdio', value: '' },
      stdioWhitespace: { transport: 'stdio', value: ' \t\n ' },
      httpUnset: { transport: 'http', value: undefined },
      httpEmpty: { transport: 'http', value: '' },
      httpWhitespace: { transport: 'http', value: ' \t\n ' },
    } as const),
  )('$name', ({ data: { transport, value } }) => {
    expectConfigError(
      readConfigFor(transport, {
        YOUTUBE_API_KEY: value,
        HTTP_PORT: 'invalid',
        HTTP_ALLOWED_HOSTS: '',
        HTTP_ALLOWED_ORIGINS: '',
      }),
      EN.CONFIG_MISSING_API_KEY,
      1001,
      {},
    )
  })

  it.each(
    caseRows(cases.trimmedApiKey, {
      stdio: 'stdio',
      http: 'http',
    } as const),
  )('$name', ({ data: transport }) => {
    const result = readConfigFor(
      transport,
      Object.freeze({ YOUTUBE_API_KEY: ' \t test-api-key \n' }),
    )

    expect(result).toEqual({
      ok: true,
      data: {
        youtubeApiKey: apiKey,
        gemini: null,
        ...(transport === 'http' ? { http: defaultHttp } : {}),
      },
    })
  })

  it(caseTitle(cases.stdioIgnoresHttp), () => {
    expect(
      readStdioConfig({
        YOUTUBE_API_KEY: apiKey,
        HTTP_PORT: 'invalid',
        HTTP_ALLOWED_HOSTS: 'https://private-settings.example/path',
        HTTP_ALLOWED_ORIGINS: '',
      }),
    ).toEqual({ ok: true, data: { youtubeApiKey: apiKey, gemini: null } })
  })

  it(caseTitle(cases.httpDefaults), () => {
    expect(readHttpConfig({ YOUTUBE_API_KEY: apiKey })).toEqual({
      ok: true,
      data: { youtubeApiKey: apiKey, gemini: null, http: defaultHttp },
    })
  })

  it.each(
    caseRows(cases.geminiConfigured, {
      stdioUnsetModel: { transport: 'stdio', model: undefined, expected: defaultGeminiModel },
      httpUnsetModel: { transport: 'http', model: undefined, expected: defaultGeminiModel },
      stdioTrimmedModel: { transport: 'stdio', model: ' \t test-model \n', expected: 'test-model' },
      httpTrimmedModel: { transport: 'http', model: ' \t test-model \n', expected: 'test-model' },
      stdioEmptyModel: { transport: 'stdio', model: '', expected: defaultGeminiModel },
      httpEmptyModel: { transport: 'http', model: '', expected: defaultGeminiModel },
      stdioWhitespaceModel: { transport: 'stdio', model: ' \t\n ', expected: defaultGeminiModel },
      httpWhitespaceModel: { transport: 'http', model: ' \t\n ', expected: defaultGeminiModel },
    } as const),
  )('$name', ({ data: { transport, model, expected } }) => {
    const result = readConfigFor(transport, {
      YOUTUBE_API_KEY: apiKey,
      YOUTUBE_MCP_GEMINI_API_KEY: ` \t ${geminiApiKey} \n`,
      YOUTUBE_MCP_GEMINI_MODEL: model,
    })

    expect(result).toEqual({
      ok: true,
      data: {
        youtubeApiKey: apiKey,
        gemini: { apiKey: geminiApiKey, model: expected },
        ...(transport === 'http' ? { http: defaultHttp } : {}),
      },
    })
  })

  it.each(
    caseRows(cases.geminiNotConfigured, {
      stdioUnset: { transport: 'stdio', value: undefined },
      stdioEmpty: { transport: 'stdio', value: '' },
      stdioWhitespace: { transport: 'stdio', value: ' \t\n ' },
      httpUnset: { transport: 'http', value: undefined },
      httpEmpty: { transport: 'http', value: '' },
      httpWhitespace: { transport: 'http', value: ' \t\n ' },
    } as const),
  )('$name', ({ data: { transport, value } }) => {
    const result = readConfigFor(transport, {
      YOUTUBE_API_KEY: apiKey,
      YOUTUBE_MCP_GEMINI_API_KEY: value,
      YOUTUBE_MCP_GEMINI_MODEL: 'test-model',
      // Other tools and the Gemini SDK read these shared names, so the server must not adopt them.
      GEMINI_API_KEY: 'shared-gemini-api-key',
      GOOGLE_API_KEY: 'shared-google-api-key',
    })

    expect(result).toEqual({
      ok: true,
      data: {
        youtubeApiKey: apiKey,
        gemini: null,
        ...(transport === 'http' ? { http: defaultHttp } : {}),
      },
    })
  })

  it.each(
    caseRows(cases.geminiKeyWithoutYoutubeKey, {
      stdio: 'stdio',
      http: 'http',
    } as const),
  )('$name', ({ data: transport }) => {
    expectConfigError(
      readConfigFor(transport, { YOUTUBE_MCP_GEMINI_API_KEY: geminiApiKey }),
      EN.CONFIG_MISSING_API_KEY,
      1001,
      {},
    )
  })

  it.each(
    caseRows(cases.validPort, {
      minimum: { value: '1', expected: 1 },
      maximum: { value: '65535', expected: 65535 },
      configured: { value: '8080', expected: 8080 },
      leadingZeros: { value: '03000', expected: 3000 },
      whitespace: { value: ' \t8080\n ', expected: 8080 },
    }),
  )('$name', ({ data: { value, expected } }) => {
    expect(readHttpConfig({ YOUTUBE_API_KEY: apiKey, HTTP_PORT: value })).toEqual({
      ok: true,
      data: {
        youtubeApiKey: apiKey,
        gemini: null,
        http: { ...defaultHttp, port: expected },
      },
    })
  })

  it.each(
    caseRows(cases.invalidPort, {
      empty: '',
      whitespace: ' \t\n ',
      zero: '0',
      negative: '-1',
      aboveMaximum: '65536',
      fractional: '3000.5',
      exponent: '3e3',
      hexadecimal: '0xBB8',
      positiveSign: '+3000',
      trailingText: '3000port',
      internalWhitespace: '30 00',
      overflow: '9'.repeat(400),
    }),
  )('$name', ({ data: value }) => {
    expectConfigError(
      readHttpConfig({ YOUTUBE_API_KEY: apiKey, HTTP_PORT: value }),
      EN.CONFIG_INVALID_HTTP_CONFIG,
      1002,
      { fieldName: 'HTTP_PORT' },
    )
  })

  describe.each([
    {
      fieldName: 'HTTP_ALLOWED_HOSTS',
      property: 'allowedHostnames',
      hostCases: cases.allowedHosts,
    },
    {
      fieldName: 'HTTP_ALLOWED_ORIGINS',
      property: 'allowedOriginHostnames',
      hostCases: cases.allowedOrigins,
    },
  ] as const)('$fieldName', ({ fieldName, property, hostCases }) => {
    it.each(
      caseRows(hostCases.valid, {
        replacement: { value: 'example.com', expected: ['example.com'] },
        normalized: {
          value: ' EXAMPLE.com , localhost, example.COM , LOCALHOST ',
          expected: ['example.com', 'localhost'],
        },
        ipAddresses: {
          value: '127.0.0.1,[::1],[2001:DB8::1]',
          expected: ['127.0.0.1', '[::1]', '[2001:db8::1]'],
        },
      }),
    )('$name', ({ data: { value, expected } }) => {
      expect(readHttpConfig({ YOUTUBE_API_KEY: apiKey, [fieldName]: value })).toEqual({
        ok: true,
        data: {
          youtubeApiKey: apiKey,
          gemini: null,
          http: { ...defaultHttp, [property]: expected },
        },
      })
    })

    it.each(
      caseRows(hostCases.invalid, {
        empty: '',
        whitespace: ' \t\n ',
        leadingComma: ',localhost',
        trailingComma: 'localhost,',
        emptyElement: 'localhost, ,example.com',
        url: 'https://private-settings.example/path?token=private-token',
        path: 'localhost/path',
        query: 'localhost?token=private-token',
        fragment: 'localhost#section',
        port: 'localhost:3000',
        defaultPort: 'localhost:80',
        ipv6Port: '[::1]:3000',
        userInfo: 'user:password@localhost',
        wildcard: '*.example.com',
        unicode: '例.example',
        // Reject characters outside ASCII even when lowercasing would turn them into ASCII.
        unicodeCaseMapping: '\u212A.example',
        internalSpace: 'local host',
        internalControl: 'local\thost',
        deleteControl: 'local\u007fhost',
        malformedIpv6: '[::1',
        unbracketedIpv6: '::1',
        nonCanonicalIpv6: '[0:0:0:0:0:0:0:1]',
        abbreviatedIpv4: '127.1',
        // Use percent encoding to exercise rejection of alternative hostname spellings.
        // cspell:disable-next-line
        encodedHostname: '%6cocalhost',
      }),
    )('$name', ({ data: value }) => {
      expectConfigError(
        readHttpConfig({ YOUTUBE_API_KEY: apiKey, [fieldName]: value }),
        EN.CONFIG_INVALID_HTTP_CONFIG,
        1002,
        { fieldName },
      )
    })
  })
})
