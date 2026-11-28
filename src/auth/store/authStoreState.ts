import { z } from 'zod'

import { oauthClientConfigSchema } from '#src/auth/clientConfig/desktopClientConfig'

/**
 * Validates nonempty channel IDs and OAuth refresh tokens without whitespace.
 *
 * @example
 * ```json
 * "channel-1"
 * ```
 */
const idOrTokenSchema = z.string().regex(/^\S+$/u)

/**
 * Validates one registered channel. The display name field is required and holds `null` when the title is unknown.
 *
 * @example
 * ```json
 * {
 *   "channelId": "channel-1",
 *   "displayName": null,
 *   "refreshToken": "example-refresh"
 * }
 * ```
 */
const channelRegistrationSchema = z.strictObject({
  channelId: idOrTokenSchema,
  displayName: z
    .string()
    .refine((value) => value.trim().length > 0)
    .nullable(),
  /** Refresh token used to request access tokens for reading this channel's YouTube data. */
  refreshToken: idOrTokenSchema,
})

/**
 * Validates the version and OAuth credentials shared by both store states.
 *
 * @example
 * ```json
 * {
 *   "version": 1,
 *   "clientConfig": {
 *     "clientId": "example-client",
 *     "clientSecret": "example-secret"
 *   }
 * }
 * ```
 */
const baseStateSchema = z.strictObject({
  version: z.literal(1),
  clientConfig: oauthClientConfigSchema,
})

/**
 * Ready state with a unique entry per channel. The active channel must be registered, or `null` for an empty list.
 *
 * @example
 * ```json
 * {
 *   "version": 1,
 *   "clientConfig": {
 *     "clientId": "example-client",
 *     "clientSecret": "example-secret"
 *   },
 *   "status": "ready",
 *   "channels": [
 *     {
 *       "channelId": "channel-1",
 *       "displayName": null,
 *       "refreshToken": "example-refresh"
 *     }
 *   ],
 *   "activeChannelId": "channel-1"
 * }
 * ```
 */
const readyStateSchema = baseStateSchema
  .extend({
    status: z.literal('ready'),
    channels: z.array(channelRegistrationSchema),
    activeChannelId: idOrTokenSchema.nullable(),
  })
  .refine(
    ({ channels }) => new Set(channels.map(({ channelId }) => channelId)).size === channels.length,
    { path: ['channels'], message: 'Duplicate channel ID' },
  )
  .refine(
    ({ activeChannelId, channels }) =>
      activeChannelId === null
        ? channels.length === 0
        : channels.some(({ channelId }) => channelId === activeChannelId),
    {
      path: ['activeChannelId'],
      message: 'Expected a registered channel or an empty registration list',
    },
  )

/**
 * Revocation disables all channels. The pending list records the tokens still to revoke if logout resumes.
 *
 * @example
 * ```json
 * {
 *   "version": 1,
 *   "clientConfig": {
 *     "clientId": "example-client",
 *     "clientSecret": "example-secret"
 *   },
 *   "status": "revoking",
 *   "activeChannelId": null,
 *   "pendingRefreshTokens": [
 *     "example-refresh"
 *   ]
 * }
 * ```
 */
const revokingStateSchema = baseStateSchema.extend({
  status: z.literal('revoking'),
  activeChannelId: z.null(),
  pendingRefreshTokens: z.array(idOrTokenSchema).min(1),
})

/**
 * Stored Google client credentials and either the ready channel registrations or the pending revocations.
 *
 * @example
 * ```json
 * {
 *   "version": 1,
 *   "clientConfig": {
 *     "clientId": "example-client",
 *     "clientSecret": "example-secret"
 *   },
 *   "status": "ready",
 *   "channels": [
 *     {
 *       "channelId": "channel-1",
 *       "displayName": null,
 *       "refreshToken": "example-refresh"
 *     }
 *   ],
 *   "activeChannelId": "channel-1"
 * }
 * ```
 *
 * @example
 * ```json
 * {
 *   "version": 1,
 *   "clientConfig": {
 *     "clientId": "example-client",
 *     "clientSecret": "example-secret"
 *   },
 *   "status": "revoking",
 *   "activeChannelId": null,
 *   "pendingRefreshTokens": [
 *     "example-refresh"
 *   ]
 * }
 * ```
 */
export const authStoreStateSchema = z.discriminatedUnion('status', [
  readyStateSchema,
  revokingStateSchema,
])

/**
 * Validated authorization record for this OS account.
 *
 * @useDeclaredType
 */
export type AuthStoreState = z.output<typeof authStoreStateSchema>
