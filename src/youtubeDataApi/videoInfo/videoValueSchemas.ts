import { z } from 'zod'

/**
 * Validates a timestamp and converts it to UTC ISO 8601 format.
 *
 * @remarks
 * Requires a valid date and an explicit UTC or numeric offset. Null and undefined pass through
 * unchanged.
 *
 * @example
 * ```ts
 * dateTimeSchema.parse('2024-01-01T09:00:00+09:00') // '2024-01-01T00:00:00.000Z'
 * ```
 */
export const dateTimeSchema = z
  .string({ error: 'Expected a string or null' })
  // Reject invalid dates and timestamps that would depend on the machine's time zone.
  .pipe(z.iso.datetime({ offset: true, error: 'Expected a valid date string' }))
  // Normalize only validated timestamps.
  .transform((value) => new Date(value).toISOString())
  .nullish()

/**
 * Validates a nonnegative safe integer dimension. Missing and null values become null.
 *
 * @remarks
 * Strings are never coerced to numbers. Fractional negative values can produce both integer and
 * range issues.
 *
 * @example
 * ```ts
 * dimensionSchema.parse(undefined) // null
 * ```
 */
const dimensionSchema = z
  .number({ error: 'Expected a finite number' })
  .refine(Number.isInteger, { error: 'Expected an integer' })
  .min(Number.MIN_SAFE_INTEGER, { error: 'Expected a value within the safe integer range' })
  .max(Number.MAX_SAFE_INTEGER, { error: 'Expected a value within the safe integer range' })
  .nonnegative({ error: 'Expected a non-negative value' })
  .nullish()
  .transform((value) => value ?? null)

/**
 * Validates a thumbnail and supplies null for missing dimensions. Unknown fields are stripped.
 *
 * @remarks
 * The URL must be a nonempty string. Relative paths and whitespace are preserved without checking
 * reachability.
 *
 * @example
 * ```ts
 * thumbnailSchema.parse({ url: '/image.jpg', width: 120 }) // { url: '/image.jpg', width: 120, height: null }
 * ```
 */
const thumbnailSchema = z.object(
  {
    /** Nonempty URL string supplied by the API. */
    url: z.string({ error: 'Expected a string' }).min(1, { error: 'Expected a non-empty string' }),
    /** Width in pixels, or null when unavailable. */
    width: dimensionSchema,
    /** Height in pixels, or null when unavailable. */
    height: dimensionSchema,
  },
  { error: 'Expected a thumbnail object' },
)

/**
 * Converts a map of thumbnail candidates to an array in object enumeration order, discarding
 * candidate names.
 *
 * @remarks
 * A missing, null, or empty map becomes an empty array. An invalid candidate fails the whole map.
 *
 * @example
 * ```ts
 * thumbnailsSchema.parse({ small: { url: '/s.jpg' } }) // [{ url: '/s.jpg', width: null, height: null }]
 * ```
 */
export const thumbnailsSchema = z
  .custom<Record<string, unknown>>(
    // Check the runtime type before passing the value to Object.values.
    (value) => typeof value === 'object' && value !== null && !Array.isArray(value),
    { error: 'Expected an object' },
  )
  .nullish()
  .transform((value) => Object.values(value ?? {}))
  // Validate each candidate after conversion so issue paths contain array indices.
  .pipe(z.array(thumbnailSchema))

/** Duration pattern allowing nonnegative integer days, hours, minutes, and seconds. */
const ISO_8601_DURATION_REGEX =
  /^P(?=\d|T\d)(?:(\d+)D)?(?:T(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/

/**
 * Converts an ISO 8601 duration in whole days, hours, minutes, and seconds to a nonnegative safe
 * integer count of seconds.
 *
 * @remarks
 * Requires a component after P and after any T. Years, months, weeks, fractional values, signs, and
 * whitespace are rejected. Absent and null values pass through.
 *
 * @example
 * ```ts
 * durationSchema.parse('P1DT2H3M4S') // 93784
 * ```
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/videos#contentDetails.duration}
 */
export const durationSchema = z
  .string({ error: 'Expected a string or null' })
  .transform((durationIso, ctx) => {
    const matches = durationIso.match(ISO_8601_DURATION_REGEX)

    if (matches === null) {
      ctx.addIssue({
        code: 'custom',
        message:
          'Expected an ISO 8601 duration with non-negative integer days, hours, minutes, or seconds',
      })

      // Stop this transformation after reporting the invalid duration.
      return z.NEVER
    }

    const [, days, hours, minutes, seconds] = matches
    return (
      Number(days ?? 0) * (24 * 60 * 60) +
      Number(hours ?? 0) * (60 * 60) +
      Number(minutes ?? 0) * 60 +
      Number(seconds ?? 0)
    )
  })
  // The integer check also enforces the safe integer range.
  // This rejects infinity from excessively large components.
  .pipe(
    z
      .int({ error: 'Expected total seconds to be a safe integer' })
      .nonnegative({ error: 'Expected non-negative total seconds' }),
  )
  .nullish()

/** Largest uint64 permitted in an API decimal count string. */
const UINT64_MAX = 18_446_744_073_709_551_615n

/**
 * Validates an unsigned 64-bit decimal count without converting or rounding the original string.
 *
 * @remarks
 * Requires nonempty ASCII digits and preserves leading zeros. BigInt checks the upper bound after
 * syntax validation.
 *
 * @example
 * ```ts
 * statisticCountSchema.parse('9007199254740993') // '9007199254740993'
 * ```
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/videos#statistics}
 * @see {@link https://developers.google.com/discovery/v1/type-format}
 */
export const statisticCountSchema = z
  .string({ error: 'Expected a string' })
  .regex(/^[0-9]+$/, { error: 'Expected a non-negative decimal integer string' })
  // Check for decimal digits before calling BigInt.
  .pipe(
    z.string().refine((value) => BigInt(value) <= UINT64_MAX, {
      error: 'Expected a value within the unsigned 64-bit integer range',
    }),
  )

/**
 * Converts the API strings for manual caption availability to booleans. Missing and null values pass
 * through.
 *
 * @remarks
 * A video with only automatic captions has false. Boolean input, other spellings, and empty strings
 * are rejected.
 *
 * @example
 * ```ts
 * captionSchema.parse('true') // true
 * ```
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/videos#contentDetails.caption}
 */
export const captionSchema = z
  .enum(['true', 'false'], { error: 'Expected "true", "false", or null' })
  .transform((value) => value === 'true')
  .nullish()
