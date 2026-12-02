/**
 * Keeps a legacy HTTP session in use until its response body finishes or is cancelled.
 *
 * @param response - Response returned by the session's MCP transport.
 * @param requestSignal - Signal aborted when this HTTP connection is interrupted.
 * @param release - Releases this request's use of the session. Must return normally.
 * @returns The response to send to the client, with its original status and headers.
 */
export const trackLegacyHttpResponse = (
  response: Response,
  requestSignal: AbortSignal,
  release: () => void,
): Response => {
  if (response.body === null) {
    release()
    return response
  }

  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>()
  void response.body.pipeTo(writable, { signal: requestSignal }).then(release, release)
  return new Response(readable, response)
}
