import { z } from 'zod'

/**
 * Validates a nonempty client credential without surrounding whitespace.
 *
 * @example
 * ```json
 * "example-client"
 * ```
 */
const credentialValueSchema = z
  .string()
  .min(1)
  .refine((value) => value === value.trim())

/**
 * Validates the OAuth client ID and secret written to or read from the user's encrypted store.
 *
 * @example
 * ```json
 * {
 *   "clientId": "example-client",
 *   "clientSecret": "example-secret"
 * }
 * ```
 */
export const oauthClientConfigSchema = z.object({
  clientId: credentialValueSchema,
  clientSecret: credentialValueSchema,
})

/**
 * Validated credentials for constructing a Google OAuth client.
 *
 * @useDeclaredType
 */
export type OAuthClientConfig = z.output<typeof oauthClientConfigSchema>

/**
 * Extracts the OAuth credentials from Google's desktop configuration file and maps them to the store's field names.
 *
 * @example
 * ```json
 * {
 *   "installed": {
 *     "client_id": "example-client",
 *     "client_secret": "example-secret"
 *   }
 * }
 * ```
 */
export const desktopClientFileSchema = z
  .object({
    installed: z.object({
      client_id: credentialValueSchema,
      client_secret: credentialValueSchema,
    }),
  })
  .transform(({ installed }): OAuthClientConfig => ({
    clientId: installed.client_id,
    clientSecret: installed.client_secret,
  }))
