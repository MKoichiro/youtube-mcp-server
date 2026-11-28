import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const caseRenderSuite = {
  testFile: 'test/unit/cases/render.test.ts',
  cases: {
    columnsAndOrder: {
      id: 'unit.caseExport.columnsAndOrder',
      title: 'exports all columns in the supplied row order',
      condition: 'Two complete case descriptions are supplied in descending identifier order.',
      expectedResult:
        'Both tables contain the five named columns and preserve every value and the supplied row order.',
    },
    markdownEscaping: {
      id: 'unit.caseExport.markdownEscaping',
      title: 'preserves Markdown syntax as literal text and normalizes line breaks',
      condition:
        'A description contains HTML and Markdown syntax, existing character references, and CRLF, CR, and LF line breaks.',
      expectedResult:
        'Syntax characters become numeric references, original references remain literal, and each line break becomes a br element within one table cell.',
    },
    csvQuoting: {
      id: 'unit.caseExport.csvQuoting',
      title:
        'quotes CSV cells while preserving punctuation, line breaks, empty values, and Unicode',
      condition:
        'A description contains an empty identifier, commas, quotation marks, mixed line breaks, Japanese text, and an emoji.',
      expectedResult:
        'Every cell is quoted, embedded quotes are doubled, cell contents are unchanged, records end with CRLF, and no BOM is added.',
    },
    emptyList: {
      id: 'unit.caseExport.emptyList',
      title: 'exports table headers for an empty list',
      condition: 'No case descriptions are supplied.',
      expectedResult:
        'Markdown contains its header and separator, CSV contains its header, and neither table has data rows.',
    },
    immutableInput: {
      id: 'unit.caseExport.immutableInput',
      title: 'renders frozen descriptions without mutation or nondeterministic output',
      condition: 'The description objects and their containing array are frozen before export.',
      expectedResult:
        'Export succeeds without changing the input, and repeated calls return the same two tables.',
    },
    catalogRoundTrip: {
      id: 'unit.caseExport.catalogRoundTrip',
      title: 'preserves every catalog row and column in both export formats',
      condition: 'All unit, integration, and E2E descriptions are expanded and rendered.',
      expectedResult:
        'Reading each table reproduces every identifier, name, condition, expected result, and test file in definition order; only Markdown line breaks are normalized.',
    },
  },
} as const satisfies CaseSuite
