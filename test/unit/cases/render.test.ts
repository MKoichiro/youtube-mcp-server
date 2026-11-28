import { describe, expect, it } from 'vitest'

import { renderCaseTables } from '#scripts/test-cases/render'
import { caseTitle, listCases } from '#test/cases/helpers'
import { testCases } from '#test/cases/index'
import type { ListedCase } from '#test/cases/types'
import { caseRenderSuite } from '#test/cases/unit/cases/render'

const cases = caseRenderSuite.cases
const columns = ['ID', 'Name', 'Condition', 'Expected result', 'Test file']
const csvHeader = '"ID","Name","Condition","Expected result","Test file"\r\n'

/**
 * Reads the renderer's quoted CSV output and checks that the entire input was consumed.
 * Read the tables independently of the output formatter.
 * CSV cells may contain newlines, so splitting on line breaks would miscount records.
 * Read the entire quoted cell before checking for the next delimiter.
 *
 * @param csv - Rendered CSV text with CRLF record boundaries.
 * @returns Decoded field values grouped into records.
 * @throws An error if captures, quoting, or record boundaries are invalid.
 */
const readCsv = (csv: string): string[][] => {
  const records: string[][] = []
  let record: string[] = []
  let end = 0
  for (const match of csv.matchAll(/"((?:[^"]|"")*)"(,|\r\n)/gy)) {
    const [, raw, delimiter] = match
    if (raw === undefined) {
      throw new Error('CSV capture is missing')
    }
    record.push(raw.replace(/""/g, '"'))
    end = match.index + match[0].length
    if (delimiter === '\r\n') {
      records.push(record)
      record = []
    }
  }
  // Use the sticky flag to consume input consecutively and detect gaps, trailing text and incomplete rows.
  expect(end).toBe(csv.length)
  expect(record).toEqual([])
  return records
}

/**
 * Validates the Markdown table and decodes its cell values for comparison.
 * Check row boundaries and the separator row before decoding cell text.
 * Decode numeric references once to preserve original literal references such as &#124;.
 *
 * @param markdown - Rendered table ending in a newline.
 * @returns Rows of decoded cells, excluding the alignment row.
 * @throws An assertion error for an unexpected table shape or a RangeError for an invalid character reference.
 */
const readMarkdown = (markdown: string): string[][] => {
  expect(markdown.endsWith('\n')).toBe(true)
  const lines = markdown.slice(0, -1).split('\n')
  expect(lines[1]).toMatch(/^\|(?: :?-{3,}:? \|){5}$/)
  return lines
    .filter((_, index) => index !== 1)
    .map((line) => {
      expect(line.startsWith('| ')).toBe(true)
      expect(line.endsWith(' |')).toBe(true)
      return line
        .slice(2, -2)
        .split(' | ')
        .map((cell) =>
          cell
            .replace(/<br>/g, '\n')
            .replace(/&#(\d+);/g, (_, digits: string) => String.fromCodePoint(Number(digits))),
        )
    })
}

const sample: ListedCase = {
  id: 'example.second',
  title: 'Second name',
  condition: 'Second condition',
  expectedResult: 'Second expectation',
  testFile: 'test/second.test.ts',
}

describe('renderCaseTables', () => {
  // Pass IDs in descending order to verify the renderer preserves input order.
  it(caseTitle(cases.columnsAndOrder), () => {
    const rows: ListedCase[] = [
      sample,
      {
        id: 'example.first',
        title: 'First name',
        condition: 'First condition',
        expectedResult: 'First expectation',
        testFile: 'test/first.test.ts',
      },
    ]
    const output = renderCaseTables(rows)
    const expected = [
      columns,
      [
        'example.second',
        'Second name',
        'Second condition',
        'Second expectation',
        'test/second.test.ts',
      ],
      ['example.first', 'First name', 'First condition', 'First expectation', 'test/first.test.ts'],
    ]

    expect(readMarkdown(output.markdown)).toEqual(expected)
    expect(readCsv(output.csv)).toEqual(expected)
  })

  // Cover emphasis, links and HTML characters in addition to GFM table delimiters.
  // Preserve literal character references and <br> strings and convert only input line breaks for display.
  it(caseTitle(cases.markdownEscaping), () => {
    const title = '& < > \\ | ` * _ [ ] ~ &#124; <br>\r\nnext\rlast\nend'
    const output = renderCaseTables([{ ...sample, title }])

    expect(output.markdown.split('\n')[2]).toBe(
      '| example.second | &#38; &#60; &#62; &#92; &#124; &#96; &#42; &#95; &#91; &#93; &#126; &#38;#124; &#60;br&#62;<br>next<br>last<br>end | Second condition | Second expectation | test/second.test.ts |',
    )
    expect(readMarkdown(output.markdown)[1]?.[1]).toBe(
      '& < > \\ | ` * _ [ ] ~ &#124; <br>\nnext\nlast\nend',
    )
  })

  // Round-trip cells containing quotes, commas and embedded line breaks as single values.
  // Preserve line endings within CSV cells and use CRLF only between records.
  it(caseTitle(cases.csvQuoting), () => {
    const row: ListedCase = {
      id: '',
      title: 'A, "quoted" value',
      condition: 'first\r\nsecond\rthird\nfourth',
      expectedResult: '日本語 😀',
      testFile: 'test/example.test.ts',
    }
    const output = renderCaseTables([row])

    expect(output.csv).toBe(
      csvHeader +
        '"","A, ""quoted"" value","first\r\nsecond\rthird\nfourth","日本語 😀","test/example.test.ts"\r\n',
    )
    expect(readCsv(output.csv)).toEqual([
      columns,
      [
        '',
        'A, "quoted" value',
        'first\r\nsecond\rthird\nfourth',
        '日本語 😀',
        'test/example.test.ts',
      ],
    ])
  })

  // Emit a usable table header even for a category with no tests.
  it(caseTitle(cases.emptyList), () => {
    const output = renderCaseTables([])
    expect(readMarkdown(output.markdown)).toEqual([columns])
    expect(output.csv).toBe(csvHeader)
  })

  // Freeze the array and each description to detect in-place sorting and text mutation.
  it(caseTitle(cases.immutableInput), () => {
    const rows = Object.freeze([Object.freeze({ ...sample, title: '*literal*' })])
    const original = structuredClone(rows)
    const output = renderCaseTables(rows)

    expect(rows).toEqual(original)
    expect(renderCaseTables(rows)).toEqual(output)
  })

  // Round-trip every category to cover the characters and volume of real case descriptions.
  // Compare every column to catch missing expectations and swapped fields.
  it(caseTitle(cases.catalogRoundTrip), () => {
    for (const catalog of Object.values(testCases)) {
      const rows = listCases(catalog)
      const output = renderCaseTables(rows)
      const expected = [
        columns,
        ...rows.map((row) => [row.id, row.title, row.condition, row.expectedResult, row.testFile]),
      ]

      expect(readCsv(output.csv)).toEqual(expected)
      // Normalize line breaks for Markdown comparison. The CSV check preserves original line endings.
      expect(readMarkdown(output.markdown)).toEqual(
        expected.map((row) => row.map((cell) => cell.replace(/\r\n|\r/g, '\n'))),
      )
    }
  })
})
