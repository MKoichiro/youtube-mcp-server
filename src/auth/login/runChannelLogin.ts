import { randomBytes } from 'node:crypto'

import type { AuthStore } from '#src/auth/store/authStore'
import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure } from '#src/result/index'

import { startLoginCallbackListener } from './callback/startLoginCallbackListener.ts'
import { completeChannelLogin } from './completeChannelLogin.ts'
import { createGoogleLoginRequest } from './createGoogleLoginRequest.ts'
import type { LoginChannel } from './parseLoginChannel.ts'
import { resolveLoginClientConfig } from './resolveLoginClientConfig.ts'

export interface ChannelLoginOptions {
  /** Desktop client JSON path for the first login. Omit when credentials are already stored. */
  readonly clientFilePath?: string
  /**
   * Display the consent URL synchronously in the terminal.
   *
   * @param url - Google consent URL for this login.
   * @returns `undefined` after displaying the URL.
   * @throws If the terminal cannot display the URL.
   */
  readonly showAuthorizationUrl: (url: string) => undefined
  /** Signals that the user canceled login in the terminal. */
  readonly signal: AbortSignal
}

/**
 * Run one terminal login and register the channel authorized in the browser.
 *
 * @param store - Reads the initial state and serializes the final registration update.
 * @param options - Optional client file, terminal URL display callback and cancellation signal.
 * @returns The saved channel ID and display name, or the failure that ended login.
 */
export const runChannelLogin = async (
  store: AuthStore,
  options: ChannelLoginOptions,
): Promise<Result<LoginChannel>> => {
  const { clientFilePath, showAuthorizationUrl, signal } = options
  if (signal.aborted) {
    return failure(EN.AUTH_LOGIN_ABORTED)
  }

  const initial = await readAuthStoreState(store.readRecord)
  if (!initial.ok) {
    return initial
  }
  if (signal.aborted) {
    return failure(EN.AUTH_LOGIN_ABORTED)
  }
  const config = await resolveLoginClientConfig(initial.data, clientFilePath)
  if (!config.ok) {
    return config
  }

  let state: string
  try {
    state = randomBytes(32).toString('base64url')
  } catch {
    return failure(EN.AUTH_LOGIN_REQUEST_FAILED)
  }
  const started = await startLoginCallbackListener(state, signal)
  if (!started.ok) {
    return started
  }
  await using listener = started.data

  // Display the consent URL only while the loopback listener can still receive the callback.
  const request = await Promise.race([
    createGoogleLoginRequest(config.data, listener.redirectUri, state, signal),
    listener.result.then((early) => (early.ok ? null : early)),
  ])
  if (request === null) {
    return failure(EN.AUTH_CALLBACK_INVALID, { params: { reason: 'early-callback' } })
  }
  if (!request.ok) {
    return request
  }
  if (signal.aborted) {
    return failure(EN.AUTH_LOGIN_ABORTED)
  }
  try {
    showAuthorizationUrl(request.data.authorizationUrl)
  } catch {
    return failure(EN.AUTH_LOGIN_URL_DISPLAY_FAILED)
  }

  const callback = await listener.result
  if (!callback.ok) {
    return callback
  }
  return await completeChannelLogin(
    store.withWriteLock,
    {
      initialState: initial.data,
      clientConfig: config.data,
      request: request.data,
      code: callback.data,
    },
    signal,
  )
}
