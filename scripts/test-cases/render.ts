import type { ListedCase } from '#test/cases/types'

// Share the column order and field mapping between the two output formats.
// The Expected result column describes behavior independently of assertion values and runtime status.
const columns = [
  { key: 'id', label: 'ID' },
  { key: 'title', label: 'Name' },
  { key: 'condition', label: 'Condition' },
  { key: 'expectedResult', label: 'Expected result' },
  { key: 'testFile', label: 'Test file' },
] as const satisfies readonly { key: keyof ListedCase; label: string }[]

/**
 * Encode Markdown and HTML metacharacters as numeric character references.
 * Encode ampersands in the same pass so existing character references display literally.
 * Insert line breaks last to preserve literal "<br>" strings in the input.
 *
 * @param value - Original cell text, possibly containing markup or line breaks.
 * @returns Escaped Markdown with embedded line breaks represented by HTML breaks.
 */
const markdownCell = (value: string): string =>
  value
    .replace(/[&<>\\|`*_[\]~]/g, (character) => `&#${character.charCodeAt(0)};`)
    .replace(/\r\n|\r|\n/g, '<br>')

/**
 * Quote every cell to handle empty strings, commas and embedded line breaks uniformly.
 * Preserve cell values and double embedded quotes as required by CSV.
 *
 * @param value - Original text, including any quotes, commas or line breaks.
 * @returns The quoted cell with embedded double quotes escaped.
 */
const csvCell = (value: string): string => `"${value.replaceAll('"', '""')}"`

/**
 * Render expanded case descriptions as a Markdown table and CSV with identical columns and row order.
 *
 * @remarks
 * Render in memory and preserve the input values and array.
 * Convert cell line breaks to br elements in Markdown and preserve them in CSV.
 * Separate Markdown rows with LF and CSV records with CRLF. Include headers for an empty list.
 * Omit timestamps to produce deterministic output for identical definitions.
 *
 * @param cases - Per-pattern case descriptions returned by listCases.
 * @returns Markdown and CSV strings with final line breaks, ready to save as UTF-8 without a BOM.
 */
export const renderCaseTables = (
  cases: readonly ListedCase[],
): { markdown: string; csv: string } => {
  const header = columns.map(({ label }) => label)
  const rows = cases.map((row) => columns.map(({ key }) => row[key]))
  /**
   * Render one Markdown table row.
   *
   * @param cells - Cell values in column order.
   * @returns A pipe-delimited row containing the escaped cells.
   */
  const markdownRow = (cells: readonly string[]): string =>
    `| ${cells.map(markdownCell).join(' | ')} |`

  return {
    markdown:
      [markdownRow(header), markdownRow(columns.map(() => '---')), ...rows.map(markdownRow)].join(
        '\n',
      ) + '\n',
    csv: [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n',
  }
}
