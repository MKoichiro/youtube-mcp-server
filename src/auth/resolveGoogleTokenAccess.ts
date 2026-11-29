import type { OAuth2Client } from 'google-auth-library'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result } from '#src/result/index'

import type { ParsedGoogleTokenResponse } from './parseGoogleTokenResponse.ts'
import { resolveYoutubeAccess, type YoutubeAccess } from './youtubeAccess.ts'

/**
 * Resolves YouTube access, looking up the access token only when Google omitted the scope field.
 *
 * @param tokens - Parsed access token and scopes from the same code exchange or refresh.
 * @param client - Google client configured for this operation's timeout and cancellation.
 * @param signal - Optional signal checked before resolving access and after the lookup.
 * @returns The verified YouTube access, or error 3227 if the scopes do not confirm a supported grant.
 * @throws Propagates lookup errors and the abort reason when cancellation is observed.
 */
export const resolveGoogleTokenAccess = async (
  tokens: ParsedGoogleTokenResponse,
  client: OAuth2Client,
  signal?: AbortSignal,
): Promise<Result<YoutubeAccess>> => {
  signal?.throwIfAborted()
  if (tokens.grantedScopes !== null) {
    return resolveYoutubeAccess(tokens.grantedScopes)
  }

  const { scopes } = await client.getTokenInfo(tokens.accessToken)
  signal?.throwIfAborted()
  if (!Array.isArray(scopes) || !scopes.every((scope) => typeof scope === 'string')) {
    return failure(EN.AUTH_SCOPE_NOT_GRANTED)
  }
  return resolveYoutubeAccess(scopes)
}
