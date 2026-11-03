import { ERROR_NAMES as EN } from './errors/index.ts'
import { failure, type Result, success } from './result/index.ts'

/** HTTP の待受と，要求の Host・Origin を検証する設定． */
export interface HttpConfig {
  /** 待受ポート．readHttpConfig は 1〜65535 の整数を受理する． */
  port: number
  /** Host に許可する hostname の一覧．scheme と port は含まない． */
  allowedHostnames: readonly string[]
  /** Origin に許可する hostname の一覧．Origin がない要求は許可する． */
  allowedOriginHostnames: readonly string[]
}

/**
 * HTTP 環境変数が未設定の場合に使う既定値．
 *
 * @remarks
 * 各キーは {@link HttpConfig} の項目に対応する．例えば PORT は port の既定値である．
 */
export const DEFAULT_HTTP_CONFIG = {
  PORT: 3000,
  ALLOWED_HOSTNAMES: ['localhost', '127.0.0.1', '[::1]'],
  ALLOWED_ORIGIN_HOSTNAMES: ['localhost', '127.0.0.1', '[::1]'],
} as const

/** stdio の起動に必要な設定． */
export interface StdioAppConfig {
  /** 前後の空白を除去した YouTube API キー． */
  youtubeApiKey: string
}

/** HTTP の起動に必要な設定． */
export interface HttpAppConfig extends StdioAppConfig {
  /** HTTP の待受と要求の検証に使う設定． */
  http: HttpConfig
}

/** 一つの環境変数から，検証・正規化したホスト名一覧を作る． */
const readHostnames = (
  fieldName: 'HTTP_ALLOWED_HOSTS' | 'HTTP_ALLOWED_ORIGINS',
  value: string | undefined,
  defaultValue: readonly string[],
): Result<readonly string[]> => {
  if (value === undefined) {
    return success([...defaultValue])
  }

  const entries = value.split(',').map((entry) => entry.trim())

  // 空要素・空白・制御文字・非 ASCII 文字・* を，小文字化より前に拒否する．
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

/** 両方式で必要な API キーを検証し，前後の空白を除去して返す． */
const readYoutubeApiKey = (env: Readonly<NodeJS.ProcessEnv>): Result<string> => {
  const youtubeApiKey = env.YOUTUBE_API_KEY?.trim()
  return youtubeApiKey ? success(youtubeApiKey) : failure(EN.CONFIG_MISSING_API_KEY)
}

/**
 * stdio に必要な環境変数を検証し，起動設定を返す．
 *
 * @remarks
 * API キーの前後の空白を除去し，未設定または空の場合は失敗する．
 * HTTP の環境変数は読み取らない．API キーの実際の有効性は確認しない．
 *
 * @param env - 読み取る環境変数．省略時は呼び出し時の process.env．
 * @returns 成功時は起動設定，失敗時は設定エラーを持つ Result．
 */
export const readStdioConfig = (
  env: Readonly<NodeJS.ProcessEnv> = process.env,
): Result<StdioAppConfig> => {
  const youtubeApiKey = readYoutubeApiKey(env)
  return youtubeApiKey.ok ? success({ youtubeApiKey: youtubeApiKey.data }) : youtubeApiKey
}

/**
 * HTTP に必要な環境変数を検証し，起動設定を返す．
 *
 * @remarks
 * API キーの前後の空白を除去し，未設定または空の場合は失敗する．
 * port と Host・Origin の許可 hostname を検証し，未設定の場合は {@link DEFAULT_HTTP_CONFIG} の既定値を使う．
 * API キーの実際の有効性は確認しない．
 *
 * @param env - 読み取る環境変数．省略時は呼び出し時の process.env．
 * @returns 成功時は起動設定，失敗時は設定エラーを持つ Result．
 */
export const readHttpConfig = (
  env: Readonly<NodeJS.ProcessEnv> = process.env,
): Result<HttpAppConfig> => {
  const youtubeApiKey = readYoutubeApiKey(env)
  if (!youtubeApiKey.ok) {
    return youtubeApiKey
  }

  // 未設定の場合だけ既定値を使う．空文字は検証で拒否する．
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
    http: {
      port,
      allowedHostnames: allowedHostnames.data,
      allowedOriginHostnames: allowedOriginHostnames.data,
    },
  })
}
