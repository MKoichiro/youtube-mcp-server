import { readFile } from 'node:fs/promises'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

import { desktopClientFileSchema, type OAuthClientConfig } from './desktopClientConfig.ts'

/**
 * 初回の Google 連携に使うデスクトップアプリ用設定ファイルを読み，クライアント設定を取り出す．
 *
 * @param path - 利用者が指定した JSON ファイルのパス．相対パスは現在の作業ディレクトリを起点とする．
 * @returns 検証済みのクライアント ID とシークレット，または読み出し・形式の失敗を表す AppError．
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
