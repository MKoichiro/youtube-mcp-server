import { z } from 'zod'

/**
 * Lists all registered channels without selecting a channel or accepting filters.
 *
 * @example
 * ```json
 * {}
 * ```
 */
export const listConnectedChannelsInputSchema = z.strictObject({})
