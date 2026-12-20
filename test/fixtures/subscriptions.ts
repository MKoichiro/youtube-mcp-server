import type { RequestListener } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { onTestFinished } from 'vitest'

import { createYoutubeHttpServer } from './youtubeHttpServer.ts'

/** Selected subscriber for local requests. */
export const subscriberId = 'UC0123456789012345678901'

/**
 * Creates a real OAuth SDK client backed by a loopback endpoint and a dummy token.
 *
 * @param handler - Supplies a response for each recorded SDK request.
 * @returns A promise resolving to the client, local root URL, observed requests and authorization headers.
 * @throws Rejects when the loopback endpoint cannot start.
 */
export const startSubscriptionServer = async (handler: RequestListener) => {
  const headers: (string | undefined)[] = []
  const server = await createYoutubeHttpServer((request, response) => {
    headers.push(request.headers.authorization)
    handler(request, response)
  })
  onTestFinished(server.close)
  const auth = new OAuth2Client({
    credentials: { access_token: 'subscription-token' },
    useAuthRequestParameters: false,
  })
  const youtubeClient = youtube({
    version: 'v3',
    rootUrl: server.rootUrl,
    auth,
    universeDomain: DEFAULT_UNIVERSE,
  })
  return { youtubeClient, rootUrl: server.rootUrl, requests: server.requests, headers }
}
