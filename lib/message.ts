/**
 * Named message values with application-defined keys and value types.
 *
 * @remarks
 * `Readonly` restricts assignment in TypeScript. The object retains its identity and mutability at runtime.
 * Extra fields are allowed. This type performs no runtime validation.
 * {@link formatMessage} determines which names are interpolated and how values become strings.
 */
export type MessageParams = Readonly<Record<string, unknown>>

/**
 * Replaces named placeholders in a template with string representations of the corresponding params.
 *
 * @remarks
 * Placeholders take the form `{name}`. A name starts with an ASCII letter or underscore
 * and may then contain ASCII letters, digits, and underscores.
 * Only own properties of params participate in interpolation.
 * A placeholder with no matching property is preserved.
 * Values are converted with String, including null and undefined.
 * Every occurrence is replaced once. Replacement text is treated literally.
 * Supply values suitable for publication. Interpolation preserves params and does not redact secrets.
 *
 * @param template - Text containing named placeholders.
 * @param params - Values keyed by placeholder name. Defaults to an empty object.
 * @returns The template with matching placeholders replaced.
 * @throws Propagates exceptions from property access or conversion with String.
 *
 * @example
 * ```ts
 * formatMessage('HTTP {status}: {detail}', { status: 403 }) // => 'HTTP 403: {detail}'
 * ```
 */
export const formatMessage = (template: string, params: MessageParams = {}): string =>
  template.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (placeholder, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : placeholder,
  )
