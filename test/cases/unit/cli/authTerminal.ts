import type { CaseSuite } from '#test/cases/types'

/** Cover terminal channel choices, numeric input and cancellation while awaiting input. */
export const authTerminalSuite = {
  testFile: 'test/unit/cli/authTerminal.test.ts',
  cases: {
    output: {
      id: 'unit.authTerminal.output',
      title: 'writes terminal text to stderr and reports a write failure synchronously',
      condition: 'The output descriptor accepts a write and rejects the next write.',
      expectedResult: 'Forwards the text to stderr and throws the original write error.',
    },
    quotedField: {
      id: 'unit.authTerminal.quotedField',
      title: 'quotes external channel text on one line while preserving its value',
      condition: 'The field contains quotes, newlines, terminal controls and directional controls.',
      expectedResult:
        'The quoted text contains no raw controls and decodes to the original string.',
    },
    menu: {
      id: 'unit.authTerminal.menu',
      title: 'shows ordered names, IDs and the active marker and returns the original selected ID',
      condition: 'Two names match, one name is unavailable and the selected ID contains a control.',
      expectedResult:
        'All three choices appear on separate lines and only the active row is marked.',
    },
    retry: {
      id: 'unit.authTerminal.retry',
      title: 'prompts again for invalid numbers and accepts the final line without a newline',
      condition:
        'One chunk contains empty, fractional and out of range answers followed by a valid number.',
      expectedResult:
        'Only the final number selects a channel and each invalid answer repeats the prompt.',
    },
    stopped: {
      id: 'unit.authTerminal.stopped',
      title: 'ends channel selection on terminal interruption or input closure',
      condition: 'Selection ends before a valid answer is accepted.',
      expectedResult: 'Returns 3230 and releases the close listener.',
      patterns: {
        before: { label: 'already aborted', condition: 'The signal was aborted before selection.' },
        prompt: {
          label: 'during display',
          condition: 'Writing the initial menu aborts the signal.',
        },
        waiting: {
          label: 'waiting for input',
          condition: 'The signal is aborted with the menu open.',
        },
        buffered: {
          label: 'buffered answer',
          condition: 'An invalid answer aborts selection while a valid line is already buffered.',
        },
        end: { label: 'empty input', condition: 'The input ends normally without an answer.' },
        closed: {
          label: 'input closed',
          condition: 'The input is destroyed while the menu is open.',
        },
        destroyed: {
          label: 'already closed',
          condition: 'The input was destroyed before selection.',
        },
      },
    },
    failed: {
      id: 'unit.authTerminal.failed',
      title: 'propagates terminal I/O failures and releases the close listener',
      condition: 'Reading input or writing the menu fails.',
      expectedResult: 'The promise rejects with the original failure.',
      patterns: {
        input: { label: 'input failure', condition: 'The stream emits an error while waiting.' },
        output: { label: 'output failure', condition: 'The writer throws while showing choices.' },
      },
    },
    emptyChoices: {
      id: 'unit.authTerminal.emptyChoices',
      title: 'rejects an empty choice list before displaying a menu',
      condition: 'The caller supplies no candidates on a usable input.',
      expectedResult: 'Rejects with a range error and writes no terminal output.',
    },
  },
} as const satisfies CaseSuite
