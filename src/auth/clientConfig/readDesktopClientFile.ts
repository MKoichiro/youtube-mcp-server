import { readFile } from 'node:fs/promises'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

import { desktopClientFileSchema, type OAuthClientConfig } from './desktopClientConfig.ts'

/**
 * Read the OAuth desktop client configuration supplied for the first login.
 *
 * @param path - JSON file path, relative to the working directory unless absolute.
 * @returns The validated client credentials, or a read or format failure.
 */
export const readDesktopClientFile = async (path: string): Promise<Result<OAuthClientConfig>> => {
  let bytes: Buffer
  try {
    bytes = await readFile(path)
  } catch {
    return failure(EN.AUTH_CLIENT_FILE_UNREADABLE)
  }

  let value: unknown
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    return failure(EN.AUTH_CLIENT_FILE_INVALID, { params: { reason: 'invalid-client-json' } })
  }

  const config = desktopClientFileSchema.safeParse(value)
  return config.success
    ? success(config.data)
    : failure(EN.AUTH_CLIENT_FILE_INVALID, { params: { reason: 'invalid-client-config' } })
}
