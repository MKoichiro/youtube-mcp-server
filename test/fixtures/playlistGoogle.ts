import { readFile } from 'node:fs/promises'
import { registerHooks } from 'node:module'

import { gaxios } from 'google-auth-library'

import type { AuthStore } from '#src/auth/store/authStore'
import { success } from '#src/result/index'

const recordPath = process.env.PLAYLIST_TEST_RECORD ?? ''
if (recordPath === '') {
  throw new Error('Expected a test credential record path.')
}
const realStore = import.meta.resolve('#src/auth/store/resolveAuthStore')
registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(specifier, context)
    return resolved.url === realStore ? { url: import.meta.url, shortCircuit: true } : resolved
  },
})

// 親だけが合成した連携記録を作る．資格情報・ロックは OS のものを使用しない．
const store: AuthStore = {
  readRecord: async () => {
    try {
      return success(await readFile(recordPath, 'utf8'))
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        return success(null)
      }
      throw error
    }
  },
  withWriteLock: (operation) =>
    operation(store.readRecord, () => {
      throw new Error('Unexpected test credential rotation.')
    }),
}

/** @returns 子プロセスのテスト専用保管庫． */
export const resolveAuthStore = () => success(store)

/**
 * OAuth 更新と再生リストの問い合わせを子プロセス内で処理する．
 * @param input - Google SDK が送ろうとした URL または要求．
 * @param options - SDK の要求設定．一覧ではダミーのアクセストークンを検証する．
 * @returns 固定したトークン応答，またはページサイズとトークンで選んだ YouTube 形式の応答．
 * @throws 想定した送信先・要求・認可のいずれかに一致しない場合．
 */
const createGoogleResponse = (input: string | URL | Request, options?: RequestInit): Response => {
  const url = new URL(input instanceof Request ? input.url : input)
  if (url.href === 'https://oauth2.googleapis.com/token') {
    return Response.json({
      token_type: 'Bearer',
      access_token: 'playlist-test-access',
      scope: 'https://www.googleapis.com/auth/youtube.readonly',
      expires_in: 3600,
    })
  }

  if (
    url.origin !== 'https://youtube.googleapis.com' ||
    new Headers(options?.headers).get('authorization') !== 'Bearer playlist-test-access'
  ) {
    throw new Error('Unexpected Google request or authorization.')
  }
  let rows: unknown[]
  if (url.pathname === '/youtube/v3/playlists' && url.searchParams.get('mine') === 'true') {
    rows = [
      { id: 'PL-test', snippet: { title: 'Private list' }, contentDetails: { itemCount: 2 } },
      { id: 'PL-other', snippet: { title: 'Other list' }, contentDetails: { itemCount: 0 } },
    ]
  } else if (
    url.pathname === '/youtube/v3/playlistItems' &&
    url.searchParams.get('playlistId') === 'PL-test'
  ) {
    rows = [
      { snippet: { title: 'First', resourceId: { videoId: '01234567890' } } },
      { snippet: { title: 'Second' } },
    ]
  } else {
    throw new Error('Unexpected YouTube resource or list ID.')
  }

  const pageSize = url.searchParams.get('maxResults')
  const pageToken = url.searchParams.get('pageToken')
  if (pageSize === '1' && pageToken === null) {
    return Response.json({ items: rows.slice(0, 1), nextPageToken: 'page-2' })
  }
  if (pageSize === '1' && pageToken === 'page-2') {
    return Response.json({ items: rows.slice(1) })
  }
  if (pageSize === '50' && pageToken === null) {
    return Response.json({ items: rows })
  }
  throw new Error('Unexpected page size or page token.')
}

// SDK のリクエスト組み立てと応答変換を保ち，実 HTTP 送信を子プロセス内だけで差し替える．
// eslint-disable-next-line @typescript-eslint/unbound-method
const originalRequest = gaxios.Gaxios.prototype.request
gaxios.Gaxios.prototype.request = function <T>(
  this: gaxios.Gaxios,
  options?: gaxios.GaxiosOptions,
) {
  return originalRequest.bind(this)<T>({
    ...options,
    fetchImplementation: (input, init) => Promise.resolve(createGoogleResponse(input, init)),
  })
}
