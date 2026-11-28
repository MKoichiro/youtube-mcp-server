import type { IncomingMessage, ServerResponse } from 'node:http'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'

import { parseLoginCallback } from './parseLoginCallback.ts'

/**
 * Handle an HTTP request at the temporary loopback listener and reply to the browser.
 *
 * @param request - Incoming browser request.
 * @param response - Response stream for this request.
 * @param redirectUri - Loopback redirect URL including the listener's port.
 * @param expectedState - State generated for this login.
 * @returns The code or callback failure for a matching GET, or `undefined` to keep listening for the correct request.
 */
export const handleLoginCallbackRequest = (
  request: IncomingMessage,
  response: ServerResponse,
  redirectUri: URL,
  expectedState: string,
): Result<string> | undefined => {
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('Referrer-Policy', 'no-referrer')
  response.setHeader('Connection', 'close')

  const target = request.url ?? ''
  const [pathname] = target.split('?', 1)
  const hosts = request.headersDistinct.host
  if (hosts?.length !== 1 || hosts[0] !== redirectUri.host || pathname !== redirectUri.pathname) {
    response.writeHead(404).end()
    return undefined
  }
  if (request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET' }).end()
    return undefined
  }

  const params = new URLSearchParams(target.slice(pathname.length))
  const result = parseLoginCallback(params, expectedState)
  const invalidRequest = !result.ok && result.error.name === EN.AUTH_CALLBACK_INVALID
  response.writeHead(invalidRequest ? 400 : 200, { 'Content-Type': 'text/plain; charset=utf-8' })
  response.end(
    result.ok
      ? 'Authorization code received. Return to the terminal.'
      : 'Google sign-in did not complete. Return to the terminal.',
  )
  return result
}
