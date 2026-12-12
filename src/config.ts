import { ERROR_NAMES as EN } from './errors/index.ts'
import { failure, type Result, success } from './result/index.ts'

/** HTTP listening port and rules for validating the Host and Origin headers. */
export interface HttpConfig {
  /** Listening port. readHttpConfig accepts integers from 1 through 65535. */
  port: number
  /** Allowed Host header hostnames, without schemes or ports. */
  allowedHostnames: readonly string[]
  /** Allowed Origin header hostnames. Requests without Origin are allowed. */
  allowedOriginHostnames: readonly string[]
}

/**
 * Defaults used when an HTTP environment variable is unset.
 *
 * @remarks
 * Each key corresponds to a field in {@link HttpConfig}. For example, PORT supplies the default port.
 */
export const DEFAULT_HTTP_CONFIG = {
  PORT: 3000,
  ALLOWED_HOSTNAMES: ['localhost', '127.0.0.1', '[::1]'],
  ALLOWED_ORIGIN_HOSTNAMES: ['localhost', '127.0.0.1', '[::1]'],
} as const

/**
 * Gemini model used when YOUTUBE_MCP_GEMINI_MODEL is unset, empty, or only whitespace.
 *
 * @remarks
 * Chosen from measurements on 2026-12-11. gemini-4-hydrogen read small text on the screen that
 * gemini-3.5-flash-lite misread even at high resolution, at five times the input price and about
 * twice the response time. The token estimates and limits in
 * src/tools/analyzeVideo/analysisLimits.ts follow this model.
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen'

/** Gemini settings for video analysis. They exist only when a Gemini API key is configured. */
export interface GeminiConfig {
  /** Gemini API key with leading and trailing whitespace removed. */
  apiKey: string
  /** Model name with leading and trailing whitespace removed, or {@link DEFAULT_GEMINI_MODEL}. */
  model: string
}

/** Configuration required for stdio startup. */
export interface StdioAppConfig {
  /** YouTube API key with leading and trailing whitespace removed. */
  youtubeApiKey: string
  /** Gemini settings, or null when no Gemini API key is configured. */
  gemini: GeminiConfig | null
}

/** Configuration required for HTTP startup. */
export interface HttpAppConfig extends StdioAppConfig {
  /** HTTP listener and request validation settings. */
  http: HttpConfig
}

/**
 * Parses one environment variable into a validated, normalized list of hostnames.
 *
 * @param fieldName - Environment variable identified in validation failures.
 * @param value - Comma-separated hostnames, or undefined to use the defaults.
 * @param defaultValue - Trusted hostnames used when the variable is absent.
 * @returns Lowercase unique hostnames, the defaults, or a configuration failure.
 */
const readHostnames = (
  fieldName: 'HTTP_ALLOWED_HOSTS' | 'HTTP_ALLOWED_ORIGINS',
  value: string | undefined,
  defaultValue: readonly string[],
): Result<readonly string[]> => {
  if (value === undefined) {
    return success([...defaultValue])
  }

  const entries = value.split(',').map((entry) => entry.trim())

  // Reject empty entries, whitespace, control characters, non-ASCII characters, and wildcards before lowercasing.
  if (entries.some((entry) => !/^[\x21-\x7e]+$/u.test(entry) || entry.includes('*'))) {
    return failure(EN.CONFIG_INVALID_HTTP_CONFIG, {
      params: { fieldName },
    })
  }

  const hostnames = entries.map((entry) => entry.toLowerCase())
  const valid = hostnames.every((hostname) => {
    try {
      const url = new URL(`http://${hostname}`)
      return url.host === hostname && url.port === ''
    } catch {
      return false
    }
  })

  if (!valid) {
    return failure(EN.CONFIG_INVALID_HTTP_CONFIG, {
      params: { fieldName },
    })
  }

  return success([...new Set(hostnames)])
}

/**
 * Validates the API key shared by both transports and removes surrounding whitespace.
 *
 * @param env - Environment containing YOUTUBE_API_KEY.
 * @returns The trimmed key, or a configuration failure if it is absent or blank.
 */
const readYoutubeApiKey = (env: Readonly<NodeJS.ProcessEnv>): Result<string> => {
  const youtubeApiKey = env.YOUTUBE_API_KEY?.trim()
  return youtubeApiKey ? success(youtubeApiKey) : failure(EN.CONFIG_MISSING_API_KEY)
}

/**
 * Reads the optional Gemini settings shared by both transports.
 *
 * @remarks
 * A missing Gemini API key does not fail startup. Only video analysis becomes unavailable.
 * The model is read only together with a key.
 *
 * @param env - Environment containing YOUTUBE_MCP_GEMINI_API_KEY and YOUTUBE_MCP_GEMINI_MODEL.
 * @returns The trimmed key and model, or null when the key is absent, empty, or only whitespace.
 */
const readGeminiConfig = (env: Readonly<NodeJS.ProcessEnv>): GeminiConfig | null => {
  const apiKey = env.YOUTUBE_MCP_GEMINI_API_KEY?.trim()
  if (!apiKey) {
    return null
  }

  // Unlike the HTTP settings, an explicitly empty model falls back to the default instead of failing.
  const model = env.YOUTUBE_MCP_GEMINI_MODEL?.trim()
  return { apiKey, model: model ? model : DEFAULT_GEMINI_MODEL }
}

/**
 * Reads and validates the environment for stdio startup.
 *
 * @remarks
 * The YouTube API key is trimmed and must be present and nonempty.
 * Gemini settings are optional. Their absence does not fail startup.
 * Only stdio settings are read. Verification of the key with YouTube occurs later.
 *
 * @param env - Environment to read. Defaults to process.env at call time.
 * @returns Startup configuration on success, or a configuration error on failure.
 */
export const readStdioConfig = (
  env: Readonly<NodeJS.ProcessEnv> = process.env,
): Result<StdioAppConfig> => {
  const youtubeApiKey = readYoutubeApiKey(env)
  return youtubeApiKey.ok
    ? success({ youtubeApiKey: youtubeApiKey.data, gemini: readGeminiConfig(env) })
    : youtubeApiKey
}

/**
 * Reads and validates the environment for HTTP startup.
 *
 * @remarks
 * The YouTube API key is trimmed and must be present and nonempty.
 * Gemini settings are optional. Their absence does not fail startup.
 * The port and allowed Host and Origin hostnames default to {@link DEFAULT_HTTP_CONFIG} when unset.
 * The key's validity with YouTube is checked outside this function.
 *
 * @param env - Environment to read. Defaults to process.env at call time.
 * @returns Startup configuration on success, or a configuration error on failure.
 */
export const readHttpConfig = (
  env: Readonly<NodeJS.ProcessEnv> = process.env,
): Result<HttpAppConfig> => {
  const youtubeApiKey = readYoutubeApiKey(env)
  if (!youtubeApiKey.ok) {
    return youtubeApiKey
  }

  // Apply defaults only to unset variables. Explicit empty strings must fail validation.
  const portText = env.HTTP_PORT?.trim() ?? String(DEFAULT_HTTP_CONFIG.PORT)
  const port = Number(portText)

  if (!/^[0-9]+$/.test(portText) || port < 1 || port > 65535) {
    return failure(EN.CONFIG_INVALID_HTTP_CONFIG, {
      params: { fieldName: 'HTTP_PORT' },
    })
  }

  const allowedHostnames = readHostnames(
    'HTTP_ALLOWED_HOSTS',
    env.HTTP_ALLOWED_HOSTS,
    DEFAULT_HTTP_CONFIG.ALLOWED_HOSTNAMES,
  )
  if (allowedHostnames.ok === false) {
    return allowedHostnames
  }

  const allowedOriginHostnames = readHostnames(
    'HTTP_ALLOWED_ORIGINS',
    env.HTTP_ALLOWED_ORIGINS,
    DEFAULT_HTTP_CONFIG.ALLOWED_ORIGIN_HOSTNAMES,
  )
  if (allowedOriginHostnames.ok === false) {
    return allowedOriginHostnames
  }

  return success({
    youtubeApiKey: youtubeApiKey.data,
    gemini: readGeminiConfig(env),
    http: {
      port,
      allowedHostnames: allowedHostnames.data,
      allowedOriginHostnames: allowedOriginHostnames.data,
    },
  })
}
