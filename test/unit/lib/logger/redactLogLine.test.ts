import { describe, expect, it } from 'vitest'

import { redactLogLine } from '#lib/logger/redactLogLine'
import { caseTitle } from '#test/cases/helpers'
import { redactLogLineSuite } from '#test/cases/unit/lib/logger/redactLogLine'

const cases = redactLogLineSuite.cases

describe('redactLogLine', () => {
  // With no secrets, skip JSON parsing and preserve the line ending.
  it(caseTitle(cases.emptySecrets), () => {
    const line = '  not JSON\n\n'
    expect(redactLogLine(line, [])).toBe(line)
  })

  // Redact secrets in decoded string values even when JSON escaping changes their representation.
  it(caseTitle(cases.escapedSecret), () => {
    const secret = 'KEY_"quoted"\\path'
    const line = JSON.stringify({ msg: `prefix ${secret} suffix` }) + '\n'

    expect(redactLogLine(line, [secret])).toBe('{"msg":"prefix [Redacted] suffix"}\n')
  })

  // Traverse nested objects and arrays and preserve field names and non-string values.
  it(caseTitle(cases.nestedValues), () => {
    const line = JSON.stringify({
      secret: 'public',
      nested: { items: ['secret', { value: 'prefix secret suffix' }, 403, true, null] },
    })

    expect(JSON.parse(redactLogLine(line, ['secret']))).toEqual({
      secret: 'public',
      nested: { items: ['[Redacted]', { value: 'prefix [Redacted] suffix' }, 403, true, null] },
    })
  })

  // Replace every occurrence, including repeated and mixed secrets.
  it(caseTitle(cases.multipleSecrets), () => {
    const line = JSON.stringify({ msg: 'first-secret second-secret first-secret' })
    const secrets = Object.freeze(['first-secret', 'second-secret'])

    expect(redactLogLine(line, secrets)).toBe('{"msg":"[Redacted] [Redacted] [Redacted]"}\n')
  })

  // With a nonempty secrets list, terminate each JSON record with one newline even if no value matches.
  it(caseTitle(cases.lineEnding), () => {
    const line = '  {\n  "msg": "public"\n}\n\n'

    expect(redactLogLine(line, ['secret'])).toBe('{"msg":"public"}\n')
  })

  // Propagate parse errors to the logger so it can discard malformed records before writing any secrets.
  it(caseTitle(cases.invalidJson), () => {
    expect(() => redactLogLine('{"msg":"secret"', ['secret'])).toThrow(SyntaxError)
  })
})
