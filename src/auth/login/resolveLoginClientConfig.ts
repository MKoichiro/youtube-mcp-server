import type { OAuthClientConfig } from '#src/auth/clientConfig/desktopClientConfig'
import { readDesktopClientFile } from '#src/auth/clientConfig/readDesktopClientFile'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

/**
 * Choose the desktop client file for the first login or reuse the stored configuration.
 *
 * @param state - Validated store state, or `null` if no record exists.
 * @param clientFilePath - Path supplied through `--client-file`. Omit for subsequent logins.
 * @returns The credentials to use, or a file, configuration or revocation failure.
 */
export const resolveLoginClientConfig = async (
  state: AuthStoreState | null,
  clientFilePath?: string,
): Promise<Result<OAuthClientConfig>> => {
  if (state === null) {
    return clientFilePath === undefined
      ? failure(EN.AUTH_CLIENT_FILE_REQUIRED)
      : readDesktopClientFile(clientFilePath)
  }
  if (state.status === 'revoking') {
    return failure(EN.AUTH_REVOCATION_IN_PROGRESS)
  }
  return clientFilePath === undefined
    ? success(state.clientConfig)
    : failure(EN.AUTH_CLIENT_FILE_UNEXPECTED)
}
