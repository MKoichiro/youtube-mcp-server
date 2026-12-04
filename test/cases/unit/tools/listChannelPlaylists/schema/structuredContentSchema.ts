import type { CaseSuite } from '#test/cases/types'

/** Check one page of public playlists for a requested channel. */
export const listChannelPlaylistsOutputSchemaSuite = {
  testFile: 'test/unit/tools/listChannelPlaylists/schema/structuredContentSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.listChannelPlaylistsOutputSchema.accepted',
      title: 'preserves a valid page of public playlists',
      condition: 'The page contains the requested channel ID, public entries, and the next cursor.',
      expectedResult:
        'The public schema accepts the page and parsing preserves the channel ID, ordered entries, and cursor.',
      patterns: {
        emptyFinal: { label: 'empty final page', condition: 'There are no entries or next page.' },
        emptyContinuation: {
          label: 'empty page with a cursor',
          condition: 'The page contains no public entries and has a continuation cursor.',
        },
        publicPlaylists: {
          label: 'ordered entries with nullable fields',
          condition:
            'Several entries share a title or lack individual fields. The page includes an empty playlist, an empty title, and an unknown size.',
        },
        unknownFields: {
          label: 'all fields unknown',
          condition: 'A public playlist on the final page has three null fields.',
        },
      },
    },
    rejected: {
      id: 'unit.listChannelPlaylistsOutputSchema.rejected',
      title: 'rejects an invalid page of public playlists',
      condition: 'A page or one of its entries violates the output contract.',
      expectedResult: 'The public JSON schema and runtime validation both reject the page.',
      patterns: {
        missingChannelId: { label: 'missing channel ID', condition: 'The channel ID is absent.' },
        nullChannelId: { label: 'null channel ID', condition: 'The channel ID is null.' },
        wrongChannelPrefix: {
          label: 'wrong channel ID prefix',
          condition: 'A channel ID of the expected length starts with PL.',
        },
        shortChannelId: {
          label: 'short channel ID',
          condition: 'The channel ID is one character too short.',
        },
        invalidChannelCharacter: {
          label: 'invalid channel ID character',
          condition: 'The channel ID includes a slash.',
        },
        missingPlaylists: { label: 'missing playlists', condition: 'The playlists key is absent.' },
        nullPlaylists: { label: 'null playlists', condition: 'The playlists value is null.' },
        missingCursor: { label: 'missing cursor', condition: 'The next cursor key is absent.' },
        emptyCursor: { label: 'empty cursor', condition: 'The next cursor is an empty string.' },
        numericCursor: { label: 'numeric cursor', condition: 'The next cursor is a number.' },
        extraPageKey: {
          label: 'extra page key',
          condition: 'The page includes an extra key containing a raw page token.',
        },
        nullRow: { label: 'null entry', condition: 'The playlists array contains null.' },
        extraRowKey: {
          label: 'extra entry key',
          condition: 'A playlist includes an extra visibility property.',
        },
        missingId: { label: 'missing playlist ID', condition: 'A playlist omits its ID.' },
        missingTitle: { label: 'missing title', condition: 'A playlist omits its title.' },
        missingCount: { label: 'missing count', condition: 'A playlist omits its item count.' },
        emptyPlaylistId: { label: 'empty playlist ID', condition: 'A playlist ID is empty.' },
        invalidPlaylistCharacter: {
          label: 'invalid playlist ID character',
          condition: 'A playlist ID includes a slash.',
        },
        numericPlaylistId: {
          label: 'numeric playlist ID',
          condition: 'A playlist ID is a number.',
        },
        invalidTitle: { label: 'invalid title', condition: 'A playlist title is a boolean.' },
        negativeCount: { label: 'negative count', condition: 'An item count is negative.' },
        fractionalCount: { label: 'fractional count', condition: 'An item count is fractional.' },
        stringCount: { label: 'string count', condition: 'An item count is a string.' },
        unsafeCount: {
          label: 'unsafe count',
          condition: 'An item count exceeds the safe integer range.',
        },
      },
    },
  },
} satisfies CaseSuite
