import type { CaseSuite } from '#test/cases/types'

const validHostnamePatterns = {
  replacement: {
    label: 'one configured hostname',
    condition: 'A single hostname is configured.',
    expectedResult: 'Only the configured hostname is returned; defaults are not appended.',
  },
  normalized: {
    label: 'whitespace, uppercase names, and duplicates',
    condition: 'Hostnames include surrounding whitespace, uppercase letters, and duplicates.',
    expectedResult: 'Names are trimmed, lowercased, and deduplicated in first-seen order.',
  },
  ipAddresses: {
    label: 'canonical IPv4 and bracketed IPv6 addresses',
    condition: 'Canonical IPv4 and bracketed IPv6 addresses are configured.',
    expectedResult: 'Addresses are accepted, and uppercase IPv6 digits are lowercased.',
  },
} as const

const invalidHostnamePatterns = {
  empty: {
    label: 'an empty value',
    condition: 'The variable is explicitly empty.',
  },
  whitespace: {
    label: 'whitespace only',
    condition: 'The value contains only surrounding whitespace.',
  },
  leadingComma: {
    label: 'a leading comma',
    condition: 'The first comma-separated element is empty.',
  },
  trailingComma: {
    label: 'a trailing comma',
    condition: 'The last comma-separated element is empty.',
  },
  emptyElement: {
    label: 'an empty middle element',
    condition: 'A middle element contains only whitespace.',
  },
  url: {
    label: 'a URL containing private input',
    condition: 'An HTTPS URL containing a path and query is supplied.',
  },
  path: {
    label: 'a path',
    condition: 'A hostname is followed by a path.',
  },
  query: {
    label: 'a query',
    condition: 'A hostname is followed by a query.',
  },
  fragment: {
    label: 'a fragment',
    condition: 'A hostname is followed by a fragment.',
  },
  port: {
    label: 'a port',
    condition: 'A hostname includes a non-default port.',
  },
  defaultPort: {
    label: 'the default HTTP port',
    condition: 'A hostname explicitly includes port 80.',
  },
  ipv6Port: {
    label: 'an IPv6 port',
    condition: 'A bracketed IPv6 address includes a port.',
  },
  userInfo: {
    label: 'user information',
    condition: 'Credentials precede the hostname.',
  },
  wildcard: {
    label: 'a wildcard',
    condition: 'The hostname contains an asterisk.',
  },
  unicode: {
    label: 'a non-ASCII hostname',
    condition: 'The hostname contains a non-ASCII character.',
  },
  unicodeCaseMapping: {
    label: 'a character that lowercases to ASCII',
    condition: 'The hostname contains the Kelvin sign.',
  },
  internalSpace: {
    label: 'an internal space',
    condition: 'A space separates characters within a hostname.',
  },
  internalControl: {
    label: 'an internal control character',
    condition: 'A tab separates characters within a hostname.',
  },
  deleteControl: {
    label: 'a delete control character',
    condition: 'The hostname contains the ASCII delete character.',
  },
  malformedIpv6: {
    label: 'malformed IPv6',
    condition: 'An IPv6 address has an unmatched bracket.',
  },
  unbracketedIpv6: {
    label: 'unbracketed IPv6',
    condition: 'An IPv6 address has no enclosing brackets.',
  },
  nonCanonicalIpv6: {
    label: 'non-canonical IPv6',
    condition: 'An IPv6 address uses an uncompressed form normalized by URL parsing.',
  },
  abbreviatedIpv4: {
    label: 'abbreviated IPv4',
    condition: 'An IPv4 address uses a shortened form normalized by URL parsing.',
  },
  encodedHostname: {
    label: 'a percent-encoded hostname',
    condition: 'The hostname contains a percent-encoded letter.',
  },
} as const

/** Case definitions covering the public configuration contract. */
export const configSuite = {
  testFile: 'test/unit/config.test.ts',
  cases: {
    missingApiKey: {
      id: 'unit.config.missingApiKey',
      title: 'rejects a missing API key before HTTP validation',
      condition: 'HTTP settings are also invalid.',
      expectedResult: 'Returns CONFIG_MISSING_API_KEY (1001) with empty params and no cause.',
      patterns: {
        stdioUnset: {
          label: 'stdio with an unset API key',
          condition: 'stdio startup is selected. YOUTUBE_API_KEY is undefined.',
        },
        stdioEmpty: {
          label: 'stdio with an empty API key',
          condition: 'stdio startup is selected. YOUTUBE_API_KEY is empty.',
        },
        stdioWhitespace: {
          label: 'stdio with a whitespace-only API key',
          condition: 'stdio startup is selected. YOUTUBE_API_KEY contains only whitespace.',
        },
        httpUnset: {
          label: 'http with an unset API key',
          condition: 'http startup is selected. YOUTUBE_API_KEY is undefined.',
        },
        httpEmpty: {
          label: 'http with an empty API key',
          condition: 'http startup is selected. YOUTUBE_API_KEY is empty.',
        },
        httpWhitespace: {
          label: 'http with a whitespace-only API key',
          condition: 'http startup is selected. YOUTUBE_API_KEY contains only whitespace.',
        },
      },
    },
    trimmedApiKey: {
      id: 'unit.config.trimmedApiKey',
      title: 'trims the API key for the selected transport',
      condition: 'A frozen environment object supplies an API key with surrounding whitespace.',
      expectedResult:
        'Returns the trimmed API key and null Gemini settings, and includes HTTP settings only for HTTP.',
      patterns: {
        stdio: {
          label: 'stdio',
          condition: 'stdio startup is selected.',
        },
        http: {
          label: 'HTTP',
          condition: 'HTTP startup is selected.',
        },
      },
    },
    stdioIgnoresHttp: {
      id: 'unit.config.stdioIgnoresHttp',
      title: 'ignores invalid HTTP settings for stdio',
      condition: 'The API key is valid, but every HTTP setting is invalid.',
      expectedResult: 'Returns a successful stdio configuration without an http property.',
    },
    httpDefaults: {
      id: 'unit.config.httpDefaults',
      title: 'uses HTTP defaults only when variables are unset',
      condition: 'The API key is valid and all HTTP environment variables are absent.',
      expectedResult: 'Returns port 3000 and the documented loopback hostname lists.',
    },
    geminiConfigured: {
      id: 'unit.config.geminiConfigured',
      title: 'reads the Gemini key and model for the selected transport',
      condition:
        'The YouTube API key is valid, and YOUTUBE_MCP_GEMINI_API_KEY has surrounding whitespace.',
      expectedResult:
        'Returns Gemini settings with the trimmed key and the trimmed or default model, along with the other settings.',
      patterns: {
        stdioUnsetModel: {
          label: 'stdio with an unset model',
          condition: 'stdio startup is selected. YOUTUBE_MCP_GEMINI_MODEL is undefined.',
          expectedResult: 'The default model is returned.',
        },
        httpUnsetModel: {
          label: 'http with an unset model',
          condition: 'http startup is selected. YOUTUBE_MCP_GEMINI_MODEL is undefined.',
          expectedResult: 'The default model is returned.',
        },
        stdioTrimmedModel: {
          label: 'stdio with a configured model',
          condition:
            'stdio startup is selected. YOUTUBE_MCP_GEMINI_MODEL has surrounding whitespace.',
          expectedResult: 'The trimmed model is returned.',
        },
        httpTrimmedModel: {
          label: 'http with a configured model',
          condition:
            'http startup is selected. YOUTUBE_MCP_GEMINI_MODEL has surrounding whitespace.',
          expectedResult: 'The trimmed model is returned.',
        },
        stdioEmptyModel: {
          label: 'stdio with an empty model',
          condition: 'stdio startup is selected. YOUTUBE_MCP_GEMINI_MODEL is empty.',
          expectedResult: 'The default model is returned instead of a configuration failure.',
        },
        httpEmptyModel: {
          label: 'http with an empty model',
          condition: 'http startup is selected. YOUTUBE_MCP_GEMINI_MODEL is empty.',
          expectedResult: 'The default model is returned instead of a configuration failure.',
        },
        stdioWhitespaceModel: {
          label: 'stdio with a whitespace-only model',
          condition:
            'stdio startup is selected. YOUTUBE_MCP_GEMINI_MODEL contains only whitespace.',
          expectedResult: 'The default model is returned instead of a configuration failure.',
        },
        httpWhitespaceModel: {
          label: 'http with a whitespace-only model',
          condition: 'http startup is selected. YOUTUBE_MCP_GEMINI_MODEL contains only whitespace.',
          expectedResult: 'The default model is returned instead of a configuration failure.',
        },
      },
    },
    geminiNotConfigured: {
      id: 'unit.config.geminiNotConfigured',
      title: 'starts without Gemini settings when the Gemini key is missing',
      condition:
        'YOUTUBE_MCP_GEMINI_API_KEY is missing or blank, while GEMINI_API_KEY, GOOGLE_API_KEY, and YOUTUBE_MCP_GEMINI_MODEL are set.',
      expectedResult:
        'Returns a successful configuration with null Gemini settings, ignoring the shared variables and the model.',
      patterns: {
        stdioUnset: {
          label: 'stdio with an unset Gemini key',
          condition: 'stdio startup is selected. YOUTUBE_MCP_GEMINI_API_KEY is undefined.',
        },
        stdioEmpty: {
          label: 'stdio with an empty Gemini key',
          condition: 'stdio startup is selected. YOUTUBE_MCP_GEMINI_API_KEY is empty.',
        },
        stdioWhitespace: {
          label: 'stdio with a whitespace-only Gemini key',
          condition:
            'stdio startup is selected. YOUTUBE_MCP_GEMINI_API_KEY contains only whitespace.',
        },
        httpUnset: {
          label: 'http with an unset Gemini key',
          condition: 'http startup is selected. YOUTUBE_MCP_GEMINI_API_KEY is undefined.',
        },
        httpEmpty: {
          label: 'http with an empty Gemini key',
          condition: 'http startup is selected. YOUTUBE_MCP_GEMINI_API_KEY is empty.',
        },
        httpWhitespace: {
          label: 'http with a whitespace-only Gemini key',
          condition:
            'http startup is selected. YOUTUBE_MCP_GEMINI_API_KEY contains only whitespace.',
        },
      },
    },
    geminiKeyWithoutYoutubeKey: {
      id: 'unit.config.geminiKeyWithoutYoutubeKey',
      title: 'still requires the YouTube API key when a Gemini key is set',
      condition: 'YOUTUBE_MCP_GEMINI_API_KEY is set, but YOUTUBE_API_KEY is undefined.',
      expectedResult: 'Returns CONFIG_MISSING_API_KEY (1001) with empty params and no cause.',
      patterns: {
        stdio: {
          label: 'stdio',
          condition: 'stdio startup is selected.',
        },
        http: {
          label: 'HTTP',
          condition: 'HTTP startup is selected.',
        },
      },
    },
    validPort: {
      id: 'unit.config.validPort',
      title: 'accepts a decimal port in range',
      condition: 'HTTP startup receives a valid API key and a port setting.',
      expectedResult: 'Returns the configured numeric port with the default hostname lists.',
      patterns: {
        minimum: {
          label: 'the minimum port',
          condition: 'The port is 1.',
        },
        maximum: {
          label: 'the maximum port',
          condition: 'The port is 65535.',
        },
        configured: {
          label: 'an explicitly configured port',
          condition: 'The port is 8080.',
        },
        leadingZeros: {
          label: 'decimal digits with leading zeros',
          condition: 'The decimal port contains leading zeros.',
        },
        whitespace: {
          label: 'surrounding whitespace',
          condition: 'The decimal port has surrounding whitespace.',
        },
      },
    },
    invalidPort: {
      id: 'unit.config.invalidPort',
      title: 'rejects an invalid HTTP port',
      condition: 'HTTP startup receives a valid API key and an invalid port setting.',
      expectedResult:
        'Returns CONFIG_INVALID_HTTP_CONFIG (1002) with only HTTP_PORT in params and no cause.',
      patterns: {
        empty: {
          label: 'an empty value',
          condition: 'The port is explicitly empty.',
        },
        whitespace: {
          label: 'whitespace only',
          condition: 'The port contains only whitespace.',
        },
        zero: {
          label: 'zero',
          condition: 'The port is zero.',
        },
        negative: {
          label: 'a negative value',
          condition: 'The port has a minus sign.',
        },
        aboveMaximum: {
          label: 'a value above the maximum',
          condition: 'The port is 65536.',
        },
        fractional: {
          label: 'a fraction',
          condition: 'The port contains a decimal point.',
        },
        exponent: {
          label: 'exponent notation',
          condition: 'The port uses exponent notation.',
        },
        hexadecimal: {
          label: 'hexadecimal notation',
          condition: 'The port uses hexadecimal notation.',
        },
        positiveSign: {
          label: 'an explicit plus sign',
          condition: 'The port has a plus sign.',
        },
        trailingText: {
          label: 'trailing text',
          condition: 'Decimal digits are followed by letters.',
        },
        internalWhitespace: {
          label: 'internal whitespace',
          condition: 'Whitespace separates decimal digits.',
        },
        overflow: {
          label: 'a numeric overflow',
          condition: 'A digits-only value exceeds the finite numeric range.',
        },
      },
    },
    allowedHosts: {
      valid: {
        id: 'unit.config.allowedHosts.valid',
        title: 'normalizes configured hostnames',
        condition: 'HTTP_ALLOWED_HOSTS is explicitly configured with valid hostnames.',
        expectedResult: 'Returns the normalized list without changing the other HTTP settings.',
        patterns: validHostnamePatterns,
      },
      invalid: {
        id: 'unit.config.allowedHosts.invalid',
        title: 'rejects invalid hostname settings',
        condition: 'HTTP_ALLOWED_HOSTS is explicitly configured with an invalid hostname list.',
        expectedResult:
          'Returns CONFIG_INVALID_HTTP_CONFIG (1002) with only HTTP_ALLOWED_HOSTS in params and no cause.',
        patterns: invalidHostnamePatterns,
      },
    },
    allowedOrigins: {
      valid: {
        id: 'unit.config.allowedOrigins.valid',
        title: 'normalizes configured hostnames',
        condition: 'HTTP_ALLOWED_ORIGINS is explicitly configured with valid hostnames.',
        expectedResult: 'Returns the normalized list without changing the other HTTP settings.',
        patterns: validHostnamePatterns,
      },
      invalid: {
        id: 'unit.config.allowedOrigins.invalid',
        title: 'rejects invalid hostname settings',
        condition: 'HTTP_ALLOWED_ORIGINS is explicitly configured with an invalid hostname list.',
        expectedResult:
          'Returns CONFIG_INVALID_HTTP_CONFIG (1002) with only HTTP_ALLOWED_ORIGINS in params and no cause.',
        patterns: invalidHostnamePatterns,
      },
    },
  },
} as const satisfies CaseSuite
