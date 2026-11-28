import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { caseRows, caseTitle, listCases } from '#test/cases/helpers'
import { testCases } from '#test/cases/index'
import type { CaseCatalog, CaseGroup } from '#test/cases/types'
import { caseCatalogSuite } from '#test/cases/unit/cases/catalog'

const cases = caseCatalogSuite.cases

// Use a small independent input to test how pattern descriptions expand and match data.
const group = {
  id: 'example.conversion',
  title: 'converts a value',
  condition: 'A value is provided.',
  expectedResult: 'The value is converted.',
  patterns: {
    first: { label: 'first value', condition: 'The first value is selected.' },
    second: {
      label: 'second value',
      condition: 'The second value is selected.',
      expectedResult: 'The second value is preserved.',
    },
  },
} as const satisfies CaseGroup

const singleGroup = {
  ...group,
  patterns: { first: group.patterns.first },
} as const satisfies CaseGroup

describe('case catalog', () => {
  // Reverse the input order to catch positional joins and verify data and definitions remain intact.
  it(caseTitle(cases.joinsByKey), () => {
    const first = Object.freeze({ input: 'first', expected: 1 })
    const second = Object.freeze({ input: 'second', expected: 2 })
    const data = Object.freeze({ second, first })
    const original = structuredClone(group)
    const rows = caseRows(group, data)

    expect(rows.map(({ name }) => name)).toEqual([
      '[example.conversion.first] converts a value: first value',
      '[example.conversion.second] converts a value: second value',
    ])
    expect(rows[0]?.data).toBe(first)
    expect(rows[1]?.data).toBe(second)
    expect(rows.map(({ definition }) => definition)).toEqual([
      {
        id: 'example.conversion.first',
        title: 'converts a value: first value',
        condition: 'A value is provided. The first value is selected.',
        expectedResult: 'The value is converted.',
      },
      {
        id: 'example.conversion.second',
        title: 'converts a value: second value',
        condition: 'A value is provided. The second value is selected.',
        expectedResult: 'The second value is preserved.',
      },
    ])
    expect(group).toEqual(original)
    expect(Object.keys(data)).toEqual(['second', 'first'])
  })

  // Undefined is a valid test input, so check key presence independently of its value.
  it(caseTitle(cases.preservesUndefined), () => {
    const rows = caseRows(singleGroup, { first: undefined })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveProperty('data', undefined)
  })

  // Check that both TypeScript and runtime validation detect the unmatched keys.
  it(caseTitle(cases.rejectsMissingKeys), () => {
    /**
     * Invokes caseRows with the mandatory data key omitted.
     *
     * @returns Never returns.
     * @throws The missing-key validation error.
     */
    const invalidCall = () => {
      // @ts-expect-error -- The required first pattern is missing.
      return caseRows(singleGroup, {})
    }
    expect(invalidCall).toThrow('missing [first]; extra []')
  })

  // Reject extra rows so data for an unregistered pattern cannot be silently discarded.
  it(caseTitle(cases.rejectsExtraKeys), () => {
    /**
     * Invokes caseRows with data for an unregistered pattern.
     *
     * @returns Never returns.
     * @throws The unexpected-key validation error.
     */
    const invalidCall = () => {
      // @ts-expect-error -- The extra key does not name a defined pattern.
      return caseRows(singleGroup, { first: 1, extra: 2 })
    }
    expect(invalidCall).toThrow('missing []; extra [extra]')
  })

  // An inherited property cannot supply a missing own data entry.
  it(caseTitle(cases.rejectsInheritedKeys), () => {
    const data = Object.create({ first: 1 }) as { first: number }
    expect(() => caseRows(singleGroup, data)).toThrow('missing [first]; extra []')
  })

  // Expand individual patterns even inside a hierarchy representing describe.each.
  it(caseTitle(cases.listsNestedCases), () => {
    const standalone = {
      id: 'example.standalone',
      title: 'preserves a value',
      condition: 'A value is provided.',
      expectedResult: 'The same value is returned.',
    }
    const catalog = {
      example: {
        testFile: 'test/example.test.ts',
        cases: { standalone, nested: { conversion: group } },
      },
    } satisfies CaseCatalog
    const rows = listCases(catalog)

    expect(rows.map(({ id }) => id)).toEqual([
      'example.standalone',
      'example.conversion.first',
      'example.conversion.second',
    ])
    expect(rows[0]).toEqual({ ...standalone, testFile: 'test/example.test.ts' })
    expect(rows[1]).toEqual({
      id: 'example.conversion.first',
      title: 'converts a value: first value',
      condition: 'A value is provided. The first value is selected.',
      expectedResult: 'The value is converted.',
      testFile: 'test/example.test.ts',
    })
    expect(rows[2]?.expectedResult).toBe('The second value is preserved.')
    expect(rows.every((row) => row.testFile === 'test/example.test.ts')).toBe(true)
    expect(rows.every((row) => !Object.hasOwn(row, 'data'))).toBe(true)
  })

  // Check the names registered by Vitest as well as the helper's return values.
  // Truncated it.each substitutions would prevent matching test results to stable IDs.
  it.each(caseRows(cases.fullParameterizedTitle, { longNamedPattern: undefined }))(
    '$name',
    ({ name, definition }) => {
      expect(definition.id.length).toBeGreaterThan(40)
      expect(expect.getState().currentTestName?.endsWith(name)).toBe(true)
    },
  )

  // Check catalog IDs, missing descriptions and test file references left behind by moves.
  it(caseTitle(cases.validatesCatalog), () => {
    const ids: string[] = []
    for (const [category, catalog] of Object.entries(testCases)) {
      const rows = listCases(catalog)
      expect(rows.length).toBeGreaterThan(0)
      for (const row of rows) {
        ids.push(row.id)
        expect(row.id).toMatch(new RegExp(`^${category}\\.[A-Za-z0-9_.-]+$`))
        for (const text of [row.title, row.condition, row.expectedResult]) {
          expect(text.trim().length).toBeGreaterThan(0)
          expect(text).not.toMatch(/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u)
        }
        expect(row.testFile.startsWith(`test/${category}/`)).toBe(true)
        const path = fileURLToPath(new URL(`../../../${row.testFile}`, import.meta.url))
        expect(existsSync(path), row.testFile).toBe(true)
      }
    }
    expect(new Set(ids).size).toBe(ids.length)
  })
})
