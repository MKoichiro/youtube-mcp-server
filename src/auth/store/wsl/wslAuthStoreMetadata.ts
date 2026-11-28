import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { z } from 'zod'

const execute = promisify(execFile)
const service = 'org.freedesktop.secrets'
/**
 * Validates the D-Bus reply for the `Locked` boolean property.
 *
 * @example
 * ```json
 * {
 *   "type": "b",
 *   "data": false
 * }
 * ```
 */
const lockedReply = z.object({ type: z.literal('b'), data: z.boolean() })

/**
 * Validates a named D-Bus path for a collection or item, excluding the unset root path.
 *
 * @example
 * ```json
 * "/collection/item"
 * ```
 */
export const wslAuthStoreObjectPath = z.string().regex(/^(?:\/[A-Za-z0-9_]+)+$/u)

/**
 * Query metadata through the user's Secret Service and decode its JSON reply.
 *
 * @param command - D-Bus method call or property read.
 * @param args - Object path, interface and remaining arguments required by the command.
 * @returns The parsed JSON reply, ready for schema validation.
 * @throws Rejects if the command fails or its output is invalid JSON.
 */
export const readWslAuthStoreMetadata = async (
  command: 'call' | 'get-property',
  ...args: string[]
): Promise<unknown> => {
  const { stdout } = await execute(
    '/usr/bin/busctl',
    ['--user', '--json=short', command, service, ...args],
    {
      encoding: 'utf8',
      timeout: 10_000,
      maxBuffer: 64 * 1024,
    },
  )
  return JSON.parse(stdout) as unknown
}

/**
 * Read the `Locked` property of a collection or item.
 *
 * @param path - D-Bus path identifying the object.
 * @param kind - Secret Service interface that owns the property.
 * @returns Whether the object is locked.
 * @throws Rejects if the property query fails or its reply has an invalid format.
 */
export const isWslAuthStoreObjectLocked = async (
  path: string,
  kind: 'Collection' | 'Item',
): Promise<boolean> => {
  const property = await readWslAuthStoreMetadata(
    'get-property',
    path,
    `org.freedesktop.Secret.${kind}`,
    'Locked',
  )
  return lockedReply.parse(property).data
}
