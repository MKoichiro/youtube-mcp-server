import { z } from 'zod'

/**
 * Optional description fields for original text, translations and subscriptions.
 *
 * @example
 * ```ts
 * descriptionFields.description.parse(null)
 * descriptionFields.descriptionTruncated.parse(false)
 * ```
 */
export const descriptionFields = {
  description: z
    .string()
    .nullable()
    .describe('Description, or null if unavailable. Omitted for a zero limit.')
    .exactOptional(),
  descriptionTruncated: z
    .boolean()
    .describe('True only if the server shortened this description.')
    .exactOptional(),
}

/**
 * Equivalent checks for clients that validate the JSON Schema without executing Zod refinements.
 *
 * @example
 * ```json
 * { "description": null, "descriptionTruncated": false }
 * ```
 */
export const descriptionConstraints = {
  if: { required: ['description'] },
  then: {
    required: ['descriptionTruncated'],
    if: { properties: { description: { type: 'null' } } },
    then: { properties: { descriptionTruncated: { const: false } } },
  },
  else: { not: { required: ['descriptionTruncated'] } },
}

/**
 * Verifies the presence and consistency of a description and its truncation flag.
 *
 * @param fields - Output object containing both description keys or neither.
 * @returns True when both keys agree and missing text is never marked truncated.
 */
export const hasValidDescription = (fields: {
  description?: string | null
  descriptionTruncated?: boolean
}): boolean =>
  (fields.description === undefined) === (fields.descriptionTruncated === undefined) &&
  !(fields.description === null && fields.descriptionTruncated === true)
