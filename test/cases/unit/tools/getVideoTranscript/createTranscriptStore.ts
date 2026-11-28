import type { CaseSuite } from '#test/cases/types'

/** Check temporary transcript storage, expiry, eviction order, capacity and protection against input mutation. */
export const createTranscriptStoreSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/createTranscriptStore.test.ts',
  cases: {
    limits: {
      id: 'unit.createTranscriptStore.limits',
      title: 'publishes the agreed storage limits',
      condition: 'The constants and a fixed empty-text fixture are inspected.',
      expectedResult:
        'The limits are 30 minutes, 100 entries, and 64 MiB; the fixture is 122 UTF-8 bytes.',
    },
    basic: {
      id: 'unit.createTranscriptStore.basic',
      title: 'saves and reads an independent transcript',
      condition: 'A new result is saved under a fresh ID.',
      expectedResult: 'Returns true and then the same stored object with the original data.',
      patterns: {
        normal: { label: 'normal text', condition: 'A normal Japanese subtitle is stored.' },
        empty: { label: 'empty transcript', condition: 'The segment array is empty.' },
        error: {
          label: 'partial error',
          condition: 'The language and some cue fields are null and an error is present.',
        },
      },
    },
    missing: {
      id: 'unit.createTranscriptStore.missing',
      title: 'does not create entries when reading or touching missing IDs',
      condition: 'An unknown ID is accessed before and after a different result is saved.',
      expectedResult:
        'peek returns null and touch returns false without affecting the existing result.',
    },
    isolated: {
      id: 'unit.createTranscriptStore.isolated',
      title: 'copies and freezes every stored mutable object',
      condition: 'The input includes a normal segment and a segment with an error.',
      expectedResult:
        'Stored arrays, segments, and errors are separate and frozen; input mutation and rejected output mutation cannot change the snapshot.',
    },
    frozenInput: {
      id: 'unit.createTranscriptStore.frozenInput',
      title: 'accepts a frozen input without reusing its objects',
      condition: 'The transcript, segment array, and segment are already frozen.',
      expectedResult: 'Saves an equal but independent transcript without modifying the input.',
    },
    independent: {
      id: 'unit.createTranscriptStore.independent',
      title: 'keeps separate store instances independent',
      condition: 'Two stores use the same ID for different data.',
      expectedResult: 'Each store returns only its own saved data.',
    },
    expiry: {
      id: 'unit.createTranscriptStore.expiry',
      title: 'expires data at the exact inactivity boundary',
      condition: 'A result is saved at a nonzero clock value and then read after a fixed interval.',
      expectedResult:
        'The result is available strictly before 30 minutes and absent at or after the deadline.',
      patterns: {
        immediate: { label: 'no elapsed time', condition: 'The result is read immediately.' },
        before: {
          label: 'one millisecond before',
          condition: 'The elapsed time is 1,799,999 milliseconds.',
        },
        exact: {
          label: 'exact deadline',
          condition: 'The elapsed time is 1,800,000 milliseconds.',
        },
        after: {
          label: 'one millisecond after',
          condition: 'The elapsed time is 1,800,001 milliseconds.',
        },
      },
    },
    peekDoesNotRefresh: {
      id: 'unit.createTranscriptStore.peekDoesNotRefresh',
      title: 'does not refresh the deadline on peek',
      condition: 'The result is read twice just before its original deadline.',
      expectedResult: 'The result still expires at the original deadline.',
    },
    touchRefreshes: {
      id: 'unit.createTranscriptStore.touchRefreshes',
      title: 'refreshes the deadline only after a valid touch',
      condition: 'The result is touched one millisecond before its original deadline.',
      expectedResult: 'It remains available until exactly 30 minutes after the touch.',
    },
    expiredTouch: {
      id: 'unit.createTranscriptStore.expiredTouch',
      title: 'never revives an expired result',
      condition: 'touch is called at the deadline and again afterward.',
      expectedResult: 'Both calls return false and the result remains absent.',
    },
    deadlineAtEntry: {
      id: 'unit.createTranscriptStore.deadlineAtEntry',
      title: 'checks the request deadline before reading the input',
      condition: 'The request is already interrupted when save starts.',
      expectedResult: 'The original reason escapes, the segments are unread, and the ID is absent.',
    },
    deadlineDuringCopy: {
      id: 'unit.createTranscriptStore.deadlineDuringCopy',
      title: 'interrupts copying between transcript segments',
      condition: 'The deadline expires while copying the first of two segments.',
      expectedResult:
        'The original reason escapes before reading the second text or storing the ID.',
    },
    deadlineBeforeJson: {
      id: 'unit.createTranscriptStore.deadlineBeforeJson',
      title: 'checks the deadline between copying and serializing',
      condition: 'The deadline expires as the input metadata is copied.',
      expectedResult: 'The original reason escapes before JSON serialization or insertion.',
    },
    deadlineAfterJson: {
      id: 'unit.createTranscriptStore.deadlineAfterJson',
      title: 'checks the deadline before measuring the stored JSON',
      condition: 'The deadline expires during JSON serialization.',
      expectedResult:
        'The original reason escapes before measuring the byte length or inserting the ID.',
    },
    deadlineOnOversize: {
      id: 'unit.createTranscriptStore.deadlineOnOversize',
      title: 'propagates the request interruption when sizing an oversized result',
      condition:
        'Measuring the byte length reports one byte over capacity and expires the request.',
      expectedResult: 'The original reason escapes before returning false and the ID is absent.',
    },
    deadlineBeforeEviction: {
      id: 'unit.createTranscriptStore.deadlineBeforeEviction',
      title: 'leaves a full store intact when interrupted before eviction',
      condition:
        'The first ID was touched and the deadline expires as save reads the storage clock.',
      expectedResult:
        'All original IDs survive; the next successful save evicts only the second ID.',
    },
    deadlineBeforeTouch: {
      id: 'unit.createTranscriptStore.deadlineBeforeTouch',
      title: 'interrupts touch without recording successful use',
      condition:
        'An oldest entry is touched just before expiry and the clock read expires the request.',
      expectedResult:
        'The same reason escapes and the previous usage time and order are preserved.',
      patterns: {
        expiry: {
          label: 'original expiry',
          condition: 'The clock advances to the original expiration time.',
          expectedResult: 'The touched entry expires at its original deadline.',
        },
        order: {
          label: 'original eviction order',
          condition: 'Another result is saved before any entry expires.',
          expectedResult: 'The touched entry is still the oldest and is evicted first.',
        },
      },
    },
    duplicate: {
      id: 'unit.createTranscriptStore.duplicate',
      title: 'rejects duplicate IDs without replacing data or refreshing time',
      condition: 'A replacement is attempted just before an existing result expires.',
      expectedResult:
        'Throws Error, keeps the original text, and expires at the original deadline.',
    },
    countAndPeek: {
      id: 'unit.createTranscriptStore.countAndPeek',
      title: 'keeps 100 entries and removes the oldest after the next save',
      condition: 'One hundred entries are saved and read, including an extra peek of the oldest.',
      expectedResult:
        'All 100 fit; the next save removes only the oldest because peek does not change usage order.',
    },
    touchOrder: {
      id: 'unit.createTranscriptStore.touchOrder',
      title: 'updates usage order even when clock values are equal',
      condition:
        'At a constant clock value, the first of 100 entries is touched before another save.',
      expectedResult: 'The second entry is removed and the touched first entry remains.',
    },
    duplicateOrder: {
      id: 'unit.createTranscriptStore.duplicateOrder',
      title: 'does not change usage order after a rejected replacement',
      condition: 'The oldest of 100 entries receives a duplicate save before a new ID is added.',
      expectedResult: 'The duplicate throws and the oldest entry is still removed next.',
    },
    expiredCount: {
      id: 'unit.createTranscriptStore.expiredCount',
      title: 'releases expired entry slots before removing valid data',
      condition:
        'Only one of 100 entries is refreshed; at the old deadline, 99 new entries are saved.',
      expectedResult:
        'The refreshed entry and all 99 new entries remain while expired entries are absent.',
    },
    exactBytes: {
      id: 'unit.createTranscriptStore.exactBytes',
      title: 'accepts exactly 64 MiB and releases its bytes after removal',
      condition:
        'A single result occupies exactly 67,108,864 UTF-8 JSON bytes, then a small result is saved.',
      expectedResult:
        'The exact-limit result is accepted and the later save replaces it without exceeding the limit.',
    },
    oversized: {
      id: 'unit.createTranscriptStore.oversized',
      title: 'rejects a result one byte over without removing existing data',
      condition: 'One hundred small results exist when a 67,108,865-byte result is submitted.',
      expectedResult:
        'Returns false, preserves every existing result, and leaves their removal order unchanged.',
    },
    totalBytes: {
      id: 'unit.createTranscriptStore.totalBytes',
      title: 'enforces the combined byte limit using the latest valid usage',
      condition:
        'Two 32 MiB results fill the capacity; the first is touched before a small third result is added.',
      expectedResult: 'Both halves fit initially, then only the older second result is removed.',
    },
    expiredBytes: {
      id: 'unit.createTranscriptStore.expiredBytes',
      title: 'subtracts expired bytes before removing a valid result',
      condition:
        'Two 32 MiB results have different deadlines; a third half is saved when only the first expires.',
      expectedResult:
        'The expired first result is removed and the valid second and new third results fit together.',
    },
    byteEncoding: {
      id: 'unit.createTranscriptStore.byteEncoding',
      title: 'counts the complete stored JSON in UTF-8 bytes',
      condition: 'Existing data leaves one byte less than the fixed expected size of a new result.',
      expectedResult:
        'The old result is removed because the new result exceeds the remaining byte budget.',
      patterns: {
        unicode: {
          label: 'Japanese and emoji',
          condition: 'Text uses multibyte UTF-8 characters.',
        },
        escapes: {
          label: 'JSON escapes',
          condition: 'Text contains a quote, line feed, backslash, NUL, and an unpaired surrogate.',
        },
        metadata: {
          label: 'metadata',
          condition: 'The language is Japanese text and subtitleType is automatic.',
        },
        error: {
          label: 'error and null fields',
          condition:
            'The error message contains Japanese and a line feed, and some cue fields are null.',
        },
      },
    },
  },
} satisfies CaseSuite
