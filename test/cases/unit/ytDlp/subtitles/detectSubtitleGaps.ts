import type { CaseSuite } from '#test/cases/types'

/** Identify remaining subtitle gaps from the final diagnostic only. */
export const detectSubtitleGapsSuite = {
  testFile: 'test/unit/ytDlp/subtitles/detectSubtitleGaps.test.ts',
  cases: {
    none: {
      id: 'unit.detectSubtitleGaps.none',
      title: 'ignores output without the final missing languages warning',
      condition: 'There is no final warning.',
      expectedResult: 'Reports no gap.',
      patterns: {
        silent: { label: 'silent', condition: 'The command produces no diagnostics.' },
        intermediate: { label: 'client warning', condition: 'A client requires a PO Token.' },
        unrelated: {
          label: 'other warning',
          condition: 'A player warning concerns other formats.',
        },
        failure: { label: 'download error', condition: 'A subtitle download failed.' },
        details: {
          label: 'isolated details',
          condition: 'Both detail phrases occur without the marker.',
        },
      },
    },
    final: {
      id: 'unit.detectSubtitleGaps.final',
      title: 'identifies the affected lists from final warning details',
      condition: 'The final missing languages warning is present.',
      expectedResult:
        'Reports only the affected kind or kinds, or unknown if none can be identified.',
      patterns: {
        manual: { label: 'manual', condition: 'The warning lists missing uploader languages.' },
        automatic: {
          label: 'automatic',
          condition: 'An intermediate warning precedes a final count of one.',
        },
        both: { label: 'both', condition: 'One warning contains both types of detail.' },
        wrapped: {
          label: 'continuation lines',
          condition: 'The two details continue on separate LF and CRLF lines.',
        },
        separate: {
          label: 'multiple warnings',
          condition: 'Two final warnings identify different kinds.',
        },
        unknown: {
          label: 'unknown',
          condition: 'The details are absent and a separate warning mentions missing languages.',
        },
        malformed: { label: 'invalid count', condition: 'The automatic count is not numeric.' },
      },
    },
  },
} as const satisfies CaseSuite
