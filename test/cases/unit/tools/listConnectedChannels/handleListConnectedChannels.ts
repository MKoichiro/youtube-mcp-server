import type { CaseSuite } from '#test/cases/types'

/** Check title lookups and the final registration check for connected channel listings. */
export const handleListConnectedChannelsSuite = {
  testFile: 'test/unit/tools/listConnectedChannels/handleListConnectedChannels.test.ts',
  cases: {
    batches: {
      id: 'unit.handleListConnectedChannels.batches',
      title: 'looks up titles in registration order',
      condition: 'Registrations stay unchanged. Titles arrive in reverse order within each batch.',
      expectedResult:
        'The handler checks the store again after all requests and returns each title with its ID in registration order.',
      patterns: {
        zero: {
          label: 'empty',
          condition: 'No channels are registered.',
          expectedResult:
            'One store read and no title lookup yield an empty list and a null selection.',
        },
        single: { label: 'one channel', condition: 'One ID fits in a single request.' },
        full: { label: 'full batch', condition: 'Fifty IDs fit in one request.' },
        split: { label: 'two batches', condition: 'The fifty-first ID requires a second request.' },
      },
    },
    missingTitle: {
      id: 'unit.handleListConnectedChannels.missingTitle',
      title: 'continues after individual titles are unavailable',
      condition: 'A successful first lookup returns null titles for all fifty IDs.',
      expectedResult:
        'The second lookup proceeds and all registrations are returned without an error field.',
    },
    failedLookup: {
      id: 'unit.handleListConnectedChannels.failedLookup',
      title: 'stops title lookups on the first failure',
      condition: 'A lookup for one of two batches fails with internal diagnostic details.',
      expectedResult:
        'The handler checks the store again, retains available names, and reports only the public error code and message in the body.',
      patterns: {
        first: {
          label: 'first batch',
          condition: 'The first batch fails before the last ID can be looked up.',
        },
        second: {
          label: 'second batch',
          condition: 'The first fifty IDs have the same known title.',
        },
      },
    },
    currentSelection: {
      id: 'unit.handleListConnectedChannels.currentSelection',
      title: 'uses the final channel selection and registration order',
      condition: 'The store changes during the two title lookups.',
      expectedResult:
        'The result includes only the final IDs in their final order with the latest selection and no extra request.',
      patterns: {
        selection: { label: 'selection only', condition: 'Only the selected channel changes.' },
        reordered: { label: 'new order', condition: 'All registrations remain in reverse order.' },
        removed: { label: 'subset', condition: 'Only two IDs remain, from different batches.' },
      },
    },
    newRegistration: {
      id: 'unit.handleListConnectedChannels.newRegistration',
      title: 'discards results after a new registration',
      condition: 'The final selection is an ID absent from the initial set.',
      expectedResult: 'Error 3210 takes precedence, with no list or extra title lookup.',
      patterns: {
        normal: { label: 'available titles', condition: 'Both lookups succeeded.' },
        failed: { label: 'failed lookup', condition: 'The first lookup failed.' },
      },
    },
    disconnected: {
      id: 'unit.handleListConnectedChannels.disconnected',
      title: 'returns an empty list when disconnection completes',
      condition: 'All registrations disappear by the final check after a failed title lookup.',
      expectedResult: 'The empty list succeeds with no active channel or error.',
    },
    storeFailure: {
      id: 'unit.handleListConnectedChannels.storeFailure',
      title: 'returns no list when registration cannot be confirmed',
      condition: 'A store read fails.',
      expectedResult:
        'The original store failure takes precedence and processing stops without a result body.',
      patterns: {
        initial: { label: 'initial read', condition: 'The store is locked before any lookup.' },
        revoking: {
          label: 'disconnection in progress',
          condition: 'Revocation starts during a failed lookup.',
        },
        final: {
          label: 'final read',
          condition: 'The store is unavailable after a failed lookup.',
        },
      },
    },
    cancelled: {
      id: 'unit.handleListConnectedChannels.cancelled',
      title: 'honors cancellation between operations',
      condition: 'A request with two possible title lookups is cancelled.',
      expectedResult: 'The original reason is thrown and no further operations are started.',
      patterns: {
        before: { label: 'before request', condition: 'The request is already cancelled.' },
        initial: {
          label: 'initial read',
          condition: 'The signal aborts during the first store read.',
        },
        batch: {
          label: 'failed lookup',
          condition: 'The signal aborts during the first lookup, which fails.',
        },
        final: {
          label: 'final read',
          condition: 'The signal aborts during the second store read.',
        },
      },
    },
  },
} satisfies CaseSuite
