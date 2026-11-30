import { readFile } from 'node:fs/promises'
import { registerHooks } from 'node:module'

import { gaxios } from 'google-auth-library'

import type { AuthStore } from '#src/auth/store/authStore'
import { success } from '#src/result/index'
import { YTF } from '#test/fixtures/youtube'

const recordPath = process.env.PLAYLIST_TEST_RECORD ?? ''
if (recordPath === '') {
  throw new Error('Expected a test credential record path.')
}
const realStore = import.meta.resolve('#src/auth/store/resolveAuthStore')
registerHooks({
  /**
   * Resolve modules normally and substitute this fixture for the platform store.
   *
   * @param specifier - Import specifier requested by the child.
   * @param context - Node.js module resolution context.
   * @param nextResolve - Next resolver in the hook chain.
   * @returns The fixture URL for the store or the original resolution.
   * @throws Propagates a resolution error from the next hook.
   */
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(specifier, context)
    return resolved.url === realStore ? { url: import.meta.url, shortCircuit: true } : resolved
  },
})

// The parent creates the synthetic authorization record. Keep credentials and locking local to the fixture.
const store: AuthStore = {
  /**
   * Read the synthetic record created by the parent.
   *
   * @returns The fixture JSON or a successful `null` if the file is absent.
   * @throws Propagates other file read errors.
   */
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
  /**
   * Run the operation against a read-only fixture.
   *
   * @param operation - Receives the fixture reader and a writer that rejects unexpected writes.
   * @returns The operation result.
   * @throws Propagates an exception if the operation attempts a write or otherwise fails.
   */
  withWriteLock: (operation) =>
    operation(store.readRecord, () => {
      throw new Error('Unexpected test credential rotation.')
    }),
}

/** @returns The authorization store for this test child process. */
export const resolveAuthStore = () => success(store)

/**
 * Handle token refresh and playlist requests inside the child process.
 *
 * @param input - URL or request prepared by the Google SDK.
 * @param options - SDK request settings, including the bearer token for OAuth requests.
 * @returns The fixed token response or YouTube page selected by page size and token.
 * @throws If the endpoint, request, credentials or pagination parameters are unexpected.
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

  const authorization = new Headers(options?.headers).get('authorization')
  const key = url.searchParams.get('key')
  const usesApiKey = key === YTF.API_KEY.DUMMY && authorization === null
  const usesOAuth = key === null && authorization === 'Bearer playlist-test-access'
  if (url.origin !== 'https://youtube.googleapis.com' || (!usesApiKey && !usesOAuth)) {
    throw new Error('Unexpected Google request or authorization.')
  }
  let rows: unknown[]
  if (
    usesOAuth &&
    url.pathname === '/youtube/v3/playlists' &&
    url.searchParams.get('mine') === 'true'
  ) {
    rows = [
      { id: 'PL-test', snippet: { title: 'Private list' }, contentDetails: { itemCount: 2 } },
      { id: 'PL-other', snippet: { title: 'Other list' }, contentDetails: { itemCount: 0 } },
    ]
  } else if (
    url.pathname === '/youtube/v3/playlistItems' &&
    url.searchParams.get('playlistId') === 'PL-test'
  ) {
    if (usesApiKey) {
      return Response.json(
        { error: { errors: [{ reason: 'playlistItemsNotAccessible' }] } },
        { status: 403 },
      )
    }
    rows = [
      { snippet: { title: 'First', resourceId: { videoId: '01234567890' } } },
      { snippet: { title: 'Second' } },
    ]
  } else if (
    usesApiKey &&
    url.pathname === '/youtube/v3/playlistItems' &&
    url.searchParams.get('playlistId') === 'PL-public'
  ) {
    rows = [
      { snippet: { title: 'Public first', resourceId: { videoId: '00000000001' } } },
      { snippet: { title: 'Public second', resourceId: { videoId: '00000000002' } } },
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

// Preserve SDK request and response processing while intercepting the outgoing HTTP request in this child.
// eslint-disable-next-line @typescript-eslint/unbound-method
const originalRequest = gaxios.Gaxios.prototype.request
/**
 * Use the SDK request machinery with child-local fixture responses.
 *
 * @typeParam T - Response data type expected by the SDK.
 * @param options - Optional SDK request settings passed through to the original method.
 * @returns The SDK response containing the selected fixture data.
 * @throws Rejects if the request does not match a fixture or the SDK cannot process its response.
 */
gaxios.Gaxios.prototype.request = function <T>(
  this: gaxios.Gaxios,
  options?: gaxios.GaxiosOptions,
) {
  return originalRequest.bind(this)<T>({
    ...options,
    /**
     * Serve the fixture selected by the SDK's outgoing request.
     *
     * @param input - Request or URL passed to fetch.
     * @param init - Optional request settings including authorization headers.
     * @returns A promise for the selected HTTP response.
     * @throws If the request does not match an expected fixture.
     */
    fetchImplementation: (input, init) => Promise.resolve(createGoogleResponse(input, init)),
  })
}
