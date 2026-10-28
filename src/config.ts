import { ERROR_NAMES as EN } from './errors/index.ts'
import { failure, type Result, success } from './result/index.ts'

export interface HttpConfig {
  port: number
  allowedHostnames: readonly string[]
  allowedOriginHostnames: readonly string[]
}

export const httpConfig: HttpConfig = {
  port: 3000,
  allowedHostnames: ['localhost', '127.0.0.1', '[::1]'],
  allowedOriginHostnames: ['localhost', '127.0.0.1', '[::1]'],
}

export type AppConfig =
  | {
      transport: 'stdio'
      youtubeApiKey: string
    }
  | {
      transport: 'http'
      youtubeApiKey: string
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

export const readConfig = (
  transport: 'stdio' | 'http',
  env: Readonly<NodeJS.ProcessEnv> = process.env,
): Result<AppConfig> => {
  const youtubeApiKey = env.YOUTUBE_API_KEY?.trim()
  if (!youtubeApiKey) {
    return failure(EN.CONFIG_MISSING_API_KEY)
  }

  if (transport === 'stdio') {
    return success({ transport: 'stdio', youtubeApiKey })
  }

  // 未設定の場合だけ既定値を使う．空文字は検証で拒否する．
  const portText = env.HTTP_PORT?.trim() ?? String(httpConfig.port)
  const port = Number(portText)

  if (!/^[0-9]+$/.test(portText) || port < 1 || port > 65535) {
    return failure(EN.CONFIG_INVALID_HTTP_CONFIG, {
      params: { fieldName: 'HTTP_PORT' },
    })
  }

  const allowedHostnames = readHostnames(
    'HTTP_ALLOWED_HOSTS',
    env.HTTP_ALLOWED_HOSTS,
    httpConfig.allowedHostnames,
  )
  if (allowedHostnames.ok === false) {
    return allowedHostnames
  }

  const allowedOriginHostnames = readHostnames(
    'HTTP_ALLOWED_ORIGINS',
    env.HTTP_ALLOWED_ORIGINS,
    httpConfig.allowedOriginHostnames,
  )
  if (allowedOriginHostnames.ok === false) {
    return allowedOriginHostnames
  }

  return success({
    transport: 'http',
    youtubeApiKey,
    http: {
      port,
      allowedHostnames: allowedHostnames.data,
      allowedOriginHostnames: allowedOriginHostnames.data,
    },
  })
}
