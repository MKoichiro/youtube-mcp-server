import type { CaseSuite } from '#test/cases/types'

/** Owner authorization, verified selection and data disposal. */
export const handleGetMyChannelInfoSuite = {
  testFile: 'test/unit/tools/getMyChannelInfo/handleGetMyChannelInfo.test.ts',
  cases: {
    success: {
      id: 'unit.handleGetMyChannelInfo.success',
      title: 'retrieves owner fields and public details together',
      condition:
        'Only read access is granted. The response has private fields and translated text.',
      expectedResult:
        'The handler requests read access once, uses a single OAuth lookup, verifies the selection and returns one detail object.',
    },
    likes: {
      id: 'unit.handleGetMyChannelInfo.likes',
      title: 'keeps other details when Liked videos is unavailable',
      condition: 'The owner ID matches and the title is available.',
      expectedResult: 'The Liked videos ID is null and the title remains visible.',
      patterns: {
        empty: {
          label: 'empty ID',
          condition: 'The Liked videos ID is empty.',
        },
        missing: {
          label: 'absent ID',
          condition: 'There are no related playlists.',
        },
        nullValue: {
          label: 'null ID',
          condition: 'The ID is explicitly null.',
        },
      },
    },
    disconnected: {
      id: 'unit.handleGetMyChannelInfo.disconnected',
      title: 'does not query YouTube without an active connection',
      condition: 'The provider reports that login is required.',
      expectedResult: 'Error 3201 is returned without a request or owner details.',
    },
    failed: {
      id: 'unit.handleGetMyChannelInfo.failed',
      title: 'keeps no body on a retrieval or identity failure',
      condition: 'The authorized lookup fails or returns unusable data.',
      expectedResult: 'The handler fails without a second request or any owner data.',
      patterns: {
        zero: {
          label: 'zero rows',
          condition: 'There is no row for the owner.',
          expectedResult: 'The response is error 3205 without data.',
        },
        multiple: {
          label: 'multiple rows',
          condition: 'The response has two channels.',
          expectedResult: 'The response is error 3205 without data.',
        },
        other: {
          label: 'different channel',
          condition: 'Another channel owns the returned details.',
          expectedResult: 'The response is error 3211 without data.',
        },
        transport: {
          label: 'failed request',
          condition: 'The request times out.',
          expectedResult: 'The response is error 3001 without data.',
        },
        bad: {
          label: 'bad response',
          condition: 'Private fields have an invalid type.',
          expectedResult: 'The response is error 3006 without data.',
        },
      },
    },
    changed: {
      id: 'unit.handleGetMyChannelInfo.changed',
      title: 'drops details if the final selection check fails',
      condition: 'The channel matched when retrieving private details.',
      expectedResult: 'The check is made after the lookup and its error is returned without data.',
      patterns: {
        selection: {
          label: 'selection changed',
          condition: 'The user changed channels.',
        },
        store: {
          label: 'recheck failed',
          condition: 'The store cannot be opened at the final check.',
        },
      },
    },
    abort: {
      id: 'unit.handleGetMyChannelInfo.abort',
      title: 'prioritizes cancellation throughout an owner lookup',
      condition: 'The caller cancels during an asynchronous operation.',
      expectedResult:
        'The promise rejects with the original reason without starting another operation.',
      patterns: {
        provider: {
          label: 'during authorization',
          condition: 'The provider receives cancellation.',
        },
        request: {
          label: 'during the API request',
          condition: 'The API completes after cancellation.',
        },
        confirm: {
          label: 'during the final check',
          condition: 'The selection is confirmed after cancellation.',
        },
      },
    },
  },
} as const satisfies CaseSuite
