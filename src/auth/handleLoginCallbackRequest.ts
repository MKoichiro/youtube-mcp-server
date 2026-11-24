import type { IncomingMessage, ServerResponse } from 'node:http'

import type { Result } from '#lib/result/index'

import { type LoginCallbackError, parseLoginCallback } from './parseLoginCallback.ts'

/**
 * 端末の一時 HTTP サーバーに届いた要求を処理し，ブラウザーに案内を返す．
 *
 * @param request - ブラウザーから届いた HTTP 要求．
 * @param response - 同じ要求への HTTP 応答．
 * @param redirectUri - 同意リクエストに指定する，待受ポートを含むループバックの戻り先 URL．
 * @param expectedState - 今回のログイン開始時に生成した state．
 * @returns 戻り先への GET なら認証コードまたは失敗理由．別の宛先やメソッドなら `undefined` を返し，待受を続ける．
 */
export const handleLoginCallbackRequest = (
  request: IncomingMessage,
  response: ServerResponse,
  redirectUri: URL,
  expectedState: string,
): Result<string, LoginCallbackError> | undefined => {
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
  const invalidRequest =
    !result.ok && (result.error === 'state-mismatch' || result.error === 'invalid-callback')
  response.writeHead(invalidRequest ? 400 : 200, { 'Content-Type': 'text/plain; charset=utf-8' })
  response.end(
    result.ok
      ? 'Authorization code received. Return to the terminal.'
      : 'Google sign-in did not complete. Return to the terminal.',
  )
  return result
}
