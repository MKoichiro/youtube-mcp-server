import { deepStrictEqual } from 'node:assert'
import { appendFile } from 'node:fs/promises'

import { languageScenarios, type LanguageUpdateBody } from './playlistLanguageUpdates.ts'

// A successful PUT advances this resource's version. A rejected or unsent change leaves it intact.
const languagePlaylists = new Map<
  string,
  {
    resource: object
    status: unknown
    version: number
    expectedWrites: LanguageUpdateBody[]
  }
>(
  languageScenarios.map(({ id, initial, steps }) => [
    id,
    {
      resource: { id, ...initial },
      status: { privacyStatus: 'private', podcastStatus: 'enabled' },
      version: 0,
      expectedWrites: steps.flatMap(({ result }) => (typeof result === 'string' ? [] : [result])),
    },
  ]),
)

const channelId = 'UCabcdefghijklmnopqrstuv'
export const ownedManagementPlaylists = [
  'PL-managed',
  'PL-conflict',
  'PL-delete',
  'PL-delete-rejected',
  ...languagePlaylists.keys(),
]
const entries = new Set(['item-selected', 'item-first', 'item-unknown', 'item-last'])
const upstreamDetail = 'fixture-upstream-private'

/**
 * Read the JSON update body forwarded by the Google SDK.
 *
 * @param body - Fetch request body.
 * @returns The object with the submitted resource ID.
 * @throws If the SDK sends an unexpected body.
 */
const readUpdate = (body: RequestInit['body']) => {
  if (typeof body !== 'string') {
    throw new Error('Expected a playlist update body.')
  }
  const resource: unknown = JSON.parse(body)
  if (
    typeof resource !== 'object' ||
    resource === null ||
    !('id' in resource) ||
    typeof resource.id !== 'string'
  ) {
    throw new Error('Expected a playlist resource with a string ID.')
  }
  return { ...resource, id: resource.id }
}

/**
 * Record request order at the fetch boundary without persisting credentials or playlist metadata.
 *
 * @param path - JSON lines file observed by the test.
 * @param url - URL passed to fetch.
 * @param options - Method and optional update body.
 * @returns A promise that resolves when the request has been recorded.
 */
export const recordPlaylistRequest = async (
  path: string,
  url: URL,
  options?: RequestInit,
): Promise<void> => {
  const query: Record<string, string> = {}
  for (const key of new Set(url.searchParams.keys())) {
    if (key !== 'key') {
      query[key] = url.searchParams.getAll(key).join(',')
    }
  }
  const method = options?.method ?? 'GET'
  const bodyId = method === 'PUT' ? readUpdate(options?.body).id : undefined
  const ifMatch = method === 'PUT' ? new Headers(options?.headers).get('if-match') : undefined
  await appendFile(
    path,
    JSON.stringify({ method, path: url.pathname, query, bodyId, ifMatch }) + '\n',
  )
}

/**
 * Respond to the requests made by the channel lookup and three management tools.
 *
 * @param url - Validated YouTube URL from the Google SDK.
 * @param options - Method, conditional headers and optional update body.
 * @param usesApiKey - Whether the request used the configured public API key.
 * @param canWrite - Whether it used the synthetic write grant.
 * @returns The configured response, or undefined to continue with the original playlist fixtures.
 * @throws If an update lacks its version header or the fixture simulates a lost response.
 */
export const playlistManagementResponse = (
  url: URL,
  options: RequestInit | undefined,
  usesApiKey: boolean,
  canWrite: boolean,
): Response | undefined => {
  const query = url.searchParams
  const method = options?.method ?? 'GET'
  if (
    usesApiKey &&
    method === 'GET' &&
    url.pathname === '/youtube/v3/channels' &&
    query.has('forHandle')
  ) {
    const handle = query.get('forHandle')
    if (handle === '@FixtureChannel') {
      return Response.json({ items: [{ id: channelId }] })
    }
    if (handle === '@MissingChannel') {
      return Response.json({ items: [] })
    }
  }
  if (
    usesApiKey &&
    method === 'GET' &&
    url.pathname === '/youtube/v3/playlists' &&
    query.get('channelId') === channelId
  ) {
    if (!query.has('pageToken')) {
      return Response.json({
        items: [{ id: 'PL-hidden', status: { privacyStatus: 'unlisted' } }],
        nextPageToken: 'public-next',
      })
    }
    deepStrictEqual(query.get('pageToken'), 'public-next')
    return Response.json({
      items: [
        {
          id: 'PL-public',
          status: { privacyStatus: 'public' },
          snippet: { title: 'Public collection' },
          contentDetails: { itemCount: 2 },
        },
      ],
    })
  }
  if (!canWrite) {
    return undefined
  }

  const id = query.get('id')
  if (url.pathname === '/youtube/v3/playlistItems') {
    if (method === 'GET' && query.has('id')) {
      return Response.json({
        items: query
          .getAll('id')
          .filter((entry) => entries.has(entry))
          .map((entry) => ({ id: entry, snippet: { playlistId: 'PL-managed' } })),
      })
    }
    if (method === 'DELETE' && id !== null && entries.has(id)) {
      if (id === 'item-unknown') {
        throw new Error(upstreamDetail)
      }
      return new Response(null, { status: 204 })
    }
  }
  if (url.pathname === '/youtube/v3/playlists') {
    if (method === 'GET' && id !== null) {
      const saved = languagePlaylists.get(id)
      if (saved !== undefined) {
        return Response.json({
          items: [
            {
              ...saved.resource,
              etag: `"version-${saved.version}"`,
              status: saved.status,
            },
          ],
        })
      }
    }
    if (method === 'GET' && (id === 'PL-managed' || id === 'PL-conflict')) {
      return Response.json({
        items: [
          {
            id,
            etag: 'original-version',
            snippet: {
              title: 'fixture-private-title',
              description: 'fixture-private-notes',
              defaultLanguage: 'ja',
            },
            status: { privacyStatus: 'private', podcastStatus: 'enabled' },
          },
        ],
      })
    }
    if (method === 'PUT') {
      const resource = readUpdate(options?.body)
      const saved = languagePlaylists.get(resource.id)
      if (saved !== undefined) {
        deepStrictEqual(new Headers(options?.headers).get('if-match'), `"version-${saved.version}"`)
        deepStrictEqual(resource, { id: resource.id, ...saved.expectedWrites[saved.version] })
        saved.resource = resource
        if ('status' in resource) {
          saved.status = resource.status
        }
        saved.version++
        return Response.json(resource)
      }
      deepStrictEqual(new Headers(options?.headers).get('if-match'), '"original-version"')
      if (resource.id === 'PL-conflict') {
        return Response.json({ error: { message: upstreamDetail } }, { status: 412 })
      }
      if (resource.id === 'PL-managed') {
        return Response.json(resource)
      }
    }
    if (method === 'DELETE' && id === 'PL-delete') {
      return new Response(null, { status: 204 })
    }
    if (method === 'DELETE' && id === 'PL-delete-rejected') {
      return Response.json(
        { error: { message: upstreamDetail, errors: [{ reason: 'playlistNotFound' }] } },
        { status: 404 },
      )
    }
  }
  return undefined
}
