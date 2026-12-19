import type { CaseSuite } from '#test/cases/types'

/** Handler orchestration, cancellation and per-input public results. */
export const handleGetChannelInfoSuite = {
  testFile: 'test/unit/tools/getChannelInfo/handleGetChannelInfo.test.ts',
  cases: {
    invalid: {
      id: 'unit.handleGetChannelInfo.invalid',
      title: 'returns unsupported references without sending requests',
      condition: 'A batch has only display names and obsolete URLs.',
      expectedResult:
        'Each original input has error 2009 in a successful result and no request starts.',
    },
    overflow: {
      id: 'unit.handleGetChannelInfo.overflow',
      title: 'rejects eleven different handles before fetching IDs',
      condition: 'A valid ID is followed by eleven handles.',
      expectedResult: 'Error 2016 has no result body and the API is never called.',
    },
    aliases: {
      id: 'unit.handleGetChannelInfo.aliases',
      title: 'uses one response for all forms of the same target',
      condition: 'An ID, handle and encoded handle URL identify one channel with translated text.',
      expectedResult:
        'The handler performs one request, preserves all input strings and creates independent public outputs.',
    },
    order: {
      id: 'unit.handleGetChannelInfo.order',
      title: 'chooses the first matching handle in input order',
      condition:
        'Two differently cased handles resolve to the same ID in reverse order and have different titles.',
      expectedResult:
        'All aliases share the first input’s successful details and the ID needs no further lookup.',
    },
    slots: {
      id: 'unit.handleGetChannelInfo.slots',
      title: 'starts a replacement immediately after one of five requests completes',
      condition:
        'Six handles share a call. Only the third request completes before the final handle starts.',
      expectedResult:
        'Five start initially. Completion releases one slot and a single timeout preserves every other result.',
    },
    isolation: {
      id: 'unit.handleGetChannelInfo.isolation',
      title: 'allocates five slots per invocation',
      condition: 'Two calls use identical targets with all initial requests pending.',
      expectedResult: 'Each independently starts five lookups and finishes all six.',
    },
    cancelled: {
      id: 'unit.handleGetChannelInfo.cancelled',
      title: 'prevents queued work after cancellation',
      condition:
        'The call is aborted while five handles are in flight and an ID and another handle are waiting.',
      expectedResult:
        'The original reason is propagated without more handle requests or an ID batch.',
    },
    maximum: {
      id: 'unit.handleGetChannelInfo.maximum',
      title: 'bounds the maximum request count',
      condition: 'Ten distinct handles and forty unrelated IDs are supplied.',
      expectedResult: 'Ten handle requests and one ID batch complete all fifty entries.',
    },
    firstFailure: {
      id: 'unit.handleGetChannelInfo.firstFailure',
      title: 'uses the first execution failure by input order',
      condition:
        'An invalid reference and a normal no-match precede a timed-out ID and a handle that fails first.',
      expectedResult:
        'The timeout represents the failed invocation and all input errors remain available.',
    },
    partial: {
      id: 'unit.handleGetChannelInfo.partial',
      title: 'limits the effect of an invalid batch',
      condition: 'A handle succeeds and two IDs are requested together.',
      expectedResult: 'Only affected inputs carry errors and the original handle result remains.',
      patterns: {
        row: {
          label: 'one malformed row',
          condition: 'The second row has invalid statistics.',
          expectedResult: 'Only that row fails with 3006.',
        },
        page: {
          label: 'unidentified row',
          condition: 'A row has no ID.',
          expectedResult: 'Both IDs fail with 3006.',
        },
        transport: {
          label: 'network failure',
          condition: 'The ID request fails.',
          expectedResult: 'Both IDs fail with 3002.',
        },
      },
    },
    empty: {
      id: 'unit.handleGetChannelInfo.empty',
      title: 'treats completed empty requests as successful',
      condition: 'A handle and a distinct ID have no match.',
      expectedResult: 'All inputs receive error 3235 and the whole call succeeds.',
    },
  },
} as const satisfies CaseSuite
