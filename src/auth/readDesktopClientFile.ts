import { readFile } from 'node:fs/promises'

import { failure, type Result, success } from '#lib/result/index'

import { desktopClientFileSchema, type OAuthClientConfig } from './desktopClientConfig.ts'

/** デスクトップアプリ用設定ファイルの読み出し，JSON の解析，設定内容の検証で生じる失敗． */
export type ClientFileError =
  'client-file-unreadable' | 'invalid-client-json' | 'invalid-client-config'

/**
 * 初回の Google 連携に使うデスクトップアプリ用設定ファイルを読み，クライアント設定を取り出す．
 *
 * @param path - 利用者が指定した JSON ファイルのパス．相対パスは現在の作業ディレクトリを起点とする．
 * @returns 検証済みのクライアント ID とシークレット．失敗時は理由だけを返す．
 */
export const readDesktopClientFile = async (
  path: string,
): Promise<Result<OAuthClientConfig, ClientFileError>> => {
  let bytes: Buffer
  try {
    bytes = await readFile(path)
  } catch {
    return failure('client-file-unreadable')
  }

  let value: unknown
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    return failure('invalid-client-json')
  }

  const config = desktopClientFileSchema.safeParse(value)
  return config.success ? success(config.data) : failure('invalid-client-config')
}
