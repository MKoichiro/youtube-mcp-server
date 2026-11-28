import { describe, expect, it } from 'vitest'

import { checkCaseRegistrations } from '#scripts/test-cases/check'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { caseCheckSuite } from '#test/cases/unit/cases/check'

const cases = caseCheckSuite.cases
const testFile = 'test/example.test.ts'
const definition = { id: 'example.first', testFile }
const registration = { name: '[example.first] first case', testFile }

describe('case registration check', () => {
  // Match IDs and paths independently of registration order or description wording.
  it(caseTitle(cases.matchesIdentifiers), () => {
    const definitions = [definition, { id: 'example.second', testFile: 'test/second.test.ts' }]
    const registrations = [
      { name: '[example.second] a revised description', testFile: 'test/second.test.ts' },
      { ...registration, name: '[example.first] another description [with brackets]' },
    ]

    expect(checkCaseRegistrations(definitions, registrations)).toEqual([])
  })

  // Detect a missing individual pattern even when its group still has registrations.
  it(caseTitle(cases.missingPattern), () => {
    const definitions = [
      { id: 'example.conversion.boolean', testFile },
      { id: 'example.conversion.null', testFile },
    ]
    const registrations = [{ name: '[example.conversion.boolean] converts a boolean', testFile }]

    expect(checkCaseRegistrations(definitions, registrations)).toEqual([
      `Missing registered test: example.conversion.null (${testFile})`,
    ])
  })

  it(caseTitle(cases.unknownIdentifier), () => {
    expect(
      checkCaseRegistrations(
        [definition],
        [registration, { name: '[example.unknown] an undeclared case', testFile }],
      ),
    ).toEqual([`Unknown case ID: example.unknown (${testFile})`])
  })

  // Detect duplicate definitions even if only one test registered and a Map would overwrite the duplicate.
  it(caseTitle(cases.duplicateDefinitions), () => {
    expect(checkCaseRegistrations([definition, { ...definition }], [registration])).toEqual([
      'Duplicate definition ID: example.first',
    ])
  })

  it.each(
    caseRows(cases.duplicateRegistrations, {
      sameFile: {
        secondFile: testFile,
        expected: [`Duplicate registered ID: example.first (${testFile}, ${testFile})`],
      },
      differentFile: {
        secondFile: 'test/other.test.ts',
        expected: [
          `Duplicate registered ID: example.first (${testFile}, test/other.test.ts)`,
          `Wrong test file: example.first: expected ${testFile}, received test/other.test.ts`,
        ],
      },
    }),
  )('$name', ({ data: { secondFile, expected } }) => {
    expect(
      checkCaseRegistrations(
        [definition],
        [registration, { ...registration, testFile: secondFile }],
      ),
    ).toEqual(expected)
  })

  // Check the declared file path even after matching an ID.
  it(caseTitle(cases.wrongFile), () => {
    expect(
      checkCaseRegistrations([definition], [{ ...registration, testFile: 'test/other.test.ts' }]),
    ).toEqual([`Wrong test file: example.first: expected ${testFile}, received test/other.test.ts`])
  })

  it.each(
    caseRows(cases.invalidIdentifierPrefix, {
      absent: 'a case without an identifier',
      embedded: 'description [example.first] at the end',
      empty: '[] an empty identifier',
      whitespace: '[example. first] an identifier containing a space',
      missingSeparator: '[example.first]description without a separator',
    }),
  )('$name', ({ data: name }) => {
    // Report malformed titles alongside the corresponding missing registrations.
    expect(checkCaseRegistrations([definition], [{ name, testFile }])).toEqual([
      `Missing case ID: ${testFile}: ${name}`,
      `Missing registered test: example.first (${testFile})`,
    ])
  })

  // Return independent discrepancies together.
  it(caseTitle(cases.collectsProblems), () => {
    expect(
      checkCaseRegistrations(
        [definition, { id: 'example.missing', testFile }],
        [
          { name: '[example.unknown] an undeclared case', testFile },
          { ...registration, testFile: 'test/other.test.ts' },
          { name: 'a case without an identifier', testFile },
        ],
      ),
    ).toEqual([
      `Unknown case ID: example.unknown (${testFile})`,
      `Wrong test file: example.first: expected ${testFile}, received test/other.test.ts`,
      `Missing case ID: ${testFile}: a case without an identifier`,
      `Missing registered test: example.missing (${testFile})`,
    ])
  })

  it(caseTitle(cases.immutableInput), () => {
    const definitions = Object.freeze([Object.freeze({ ...definition })])
    const registrations = Object.freeze([
      Object.freeze({ ...registration, testFile: 'test/other.test.ts' }),
    ])
    const original = structuredClone({ definitions, registrations })
    const problems = checkCaseRegistrations(definitions, registrations)

    expect(problems).toEqual([
      `Wrong test file: example.first: expected ${testFile}, received test/other.test.ts`,
    ])
    expect({ definitions, registrations }).toEqual(original)
    expect(checkCaseRegistrations(definitions, registrations)).toEqual(problems)
  })

  // The CLI rejects empty collections. The comparison itself only compares the two lists.
  it(caseTitle(cases.emptyLists), () => {
    expect(checkCaseRegistrations([], [])).toEqual([])
  })
})
