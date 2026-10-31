import { describe, expect, it } from 'vitest'

import { readHttpConfig, readStdioConfig } from '#src/config'
import { AppError, ERROR_NAMES as EN, type ErrorName, type ErrorParams } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { configSuite } from '#test/cases/unit/config'

const cases = configSuite.cases
const apiKey = 'test-api-key'

// 既定値は製品コードから取り込まず，設定の公開契約として比較する．
const defaultHttp = {
  port: 3000,
  allowedHostnames: ['localhost', '127.0.0.1', '[::1]'],
  allowedOriginHostnames: ['localhost', '127.0.0.1', '[::1]'],
}

/** 接続方式を変えて同じ検証を確認するテストで，対応する読み取り関数を選ぶ． */
const readConfigFor = (transport: 'stdio' | 'http', env: NodeJS.ProcessEnv) =>
  transport === 'http' ? readHttpConfig(env) : readStdioConfig(env)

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
  // 設定の入力値や URL 解析例外を，診断の cause に持ち込まない．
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
    ).toEqual({ ok: true, data: { youtubeApiKey: apiKey } })
  })

  it(caseTitle(cases.httpDefaults), () => {
    expect(readHttpConfig({ YOUTUBE_API_KEY: apiKey })).toEqual({
      ok: true,
      data: { youtubeApiKey: apiKey, http: defaultHttp },
    })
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
        // 小文字化すると ASCII になる文字も，設定の受理範囲には含めない．
        unicodeCaseMapping: '\u212A.example',
        internalSpace: 'local host',
        internalControl: 'local\thost',
        deleteControl: 'local\u007fhost',
        malformedIpv6: '[::1',
        unbracketedIpv6: '::1',
        nonCanonicalIpv6: '[0:0:0:0:0:0:0:1]',
        abbreviatedIpv4: '127.1',
        // hostname の別表記を拒否するため，意図的にパーセント符号化した値を使う．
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
