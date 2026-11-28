import type { CaseSuite } from '#test/cases/types'

/** Cover channel selection from listing terminal choices through committing against the latest stored record. */
export const runChannelSelectionSuite = {
  testFile: 'test/integration/auth/channelSelection/runChannelSelection.test.ts',
  cases: {
    switch: {
      id: 'integration.runChannelSelection.switch',
      title: 'shows only display fields and saves the selected ID against the latest record',
      condition:
        'Two identically named channels are displayed, and a token is updated during selection.',
      expectedResult:
        'Reads before prompting, locks only after the choice, and preserves the new token when saving the selected ID.',
    },
    initialState: {
      id: 'integration.runChannelSelection.initialState',
      title: 'stops before prompting when no registration can be selected',
      condition: 'The initial store read succeeds.',
      expectedResult:
        'Returns the recovery instructions for the stored state without prompting, locking or writing.',
      patterns: {
        firstLogin: {
          label: 'first login',
          condition: 'There is no record.',
          expectedResult: 'Returns 3201 with the first-login command and does not prompt or lock.',
        },
        savedConfig: {
          label: 'saved settings',
          condition: 'There are no registered channels.',
          expectedResult:
            'Returns 3201 with the login command for saved settings and does not prompt or lock.',
        },
        revoking: {
          label: 'revocation in progress',
          condition: 'The record has a pending revocation.',
          expectedResult: 'Returns 3209 and does not prompt or lock.',
        },
      },
    },
    race: {
      id: 'integration.runChannelSelection.race',
      title: 'rechecks registrations after prompting',
      condition: 'Another operation changes the record after the candidates were displayed.',
      expectedResult: 'The locked read detects the change and the current record is preserved.',
      patterns: {
        removed: {
          label: 'selected channel removed',
          condition: 'Only the other channel is still registered.',
          expectedResult: 'Returns 3210 without writing.',
        },
        revoking: {
          label: 'revocation started',
          condition: 'The store now holds pending revocations.',
          expectedResult: 'Returns 3209 without writing.',
        },
      },
    },
    outsideChoices: {
      id: 'integration.runChannelSelection.outsideChoices',
      title: 'rejects a successful choice outside the displayed list',
      condition: 'The chooser returns the ID of a new registration that was never displayed.',
      expectedResult:
        'Throws a fixed RangeError without acquiring the write lock or including the returned ID in the message.',
    },
    abort: {
      id: 'integration.runChannelSelection.abort',
      title: 'observes cancellation at the boundary between selection stages',
      condition: 'The terminal aborts before the registration can be saved.',
      expectedResult:
        'Returns 3230 without locking or writing and skips any stage that has not started.',
      patterns: {
        beforeRead: { label: 'before reading', condition: 'The signal is already aborted.' },
        duringRead: {
          label: 'during the initial read',
          condition: 'The initial read returns successfully after cancellation.',
        },
        afterChoice: {
          label: 'successful choice after cancellation',
          condition: 'The chooser signals cancellation and returns a valid ID.',
        },
      },
    },
    pendingInput: {
      id: 'integration.runChannelSelection.pendingInput',
      title: 'passes cancellation to the terminal while waiting for a choice',
      condition:
        'The chooser waits for the forwarded signal and cancels the pending input when it fires.',
      expectedResult:
        'Returns the same selection failure from the chooser and never acquires the lock.',
    },
    storeFailure: {
      id: 'integration.runChannelSelection.storeFailure',
      title: 'returns the original store failure',
      condition: 'Reading or saving the selected registration fails.',
      expectedResult: 'Returns the same failure object without producing a selected ID.',
      patterns: {
        read: { label: 'initial read failed', condition: 'The store is locked before prompting.' },
        write: {
          label: 'save failed',
          condition: 'The verified choice cannot be written to the store.',
        },
      },
    },
  },
} as const satisfies CaseSuite
