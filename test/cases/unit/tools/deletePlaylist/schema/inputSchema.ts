import type { CaseSuite } from '#test/cases/types'

/** Check the input accepted for deleting one playlist and advertised to MCP clients. */
export const deletePlaylistInputSchemaSuite = {
  testFile: 'test/unit/tools/deletePlaylist/schema/inputSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.deletePlaylistInputSchema.accepted',
      title: 'preserves the playlist string for the handler to normalize',
      condition: 'The request contains only a string playlist field.',
      expectedResult:
        'The public schema accepts the request and parsing preserves the exact reference.',
      patterns: {
        id: { label: 'playlist ID', condition: 'The reference is a raw playlist ID.' },
        url: { label: 'playlist URL', condition: 'The reference is a YouTube playlist URL.' },
        foreignUrl: {
          label: 'foreign URL',
          condition: 'The URL has a list parameter on a different host.',
        },
        empty: { label: 'empty string', condition: 'The reference is empty.' },
        padded: {
          label: 'surrounding spaces',
          condition: 'The playlist ID has leading and trailing spaces.',
        },
      },
    },
    rejected: {
      id: 'unit.deletePlaylistInputSchema.rejected',
      title: 'rejects requests outside the single-reference shape',
      condition: 'The request violates the object, reference, or allowed key requirements.',
      expectedResult: 'Both the public schema and the parser reject the entire request.',
      patterns: {
        bareString: { label: 'bare string', condition: 'The root input is a playlist ID string.' },
        missing: { label: 'missing playlist', condition: 'The required field is absent.' },
        nullReference: { label: 'null reference', condition: 'The playlist field is null.' },
        numericReference: {
          label: 'numeric reference',
          condition: 'The playlist field is a number.',
        },
        arrayReference: { label: 'array reference', condition: 'An array holds one playlist ID.' },
        confirmation: {
          label: 'confirmation token',
          condition: 'A confirmationToken field accompanies a valid playlist.',
        },
        edit: { label: 'edit field', condition: 'The request includes a title for the playlist.' },
        entries: {
          label: 'playlist entries',
          condition: 'The request supplies item IDs for individual removal.',
        },
      },
    },
    publicSchema: {
      id: 'unit.deletePlaylistInputSchema.publicSchema',
      title: 'advertises a single required string field',
      condition: 'The input schema is converted to the JSON Schema exposed to clients.',
      expectedResult:
        'Only playlist is declared, it is required, and additional keys are rejected.',
    },
  },
} satisfies CaseSuite
