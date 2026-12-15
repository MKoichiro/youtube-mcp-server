import type { CaseSuite } from '#test/cases/types'

/** Empty input for listing all connected channels. */
export const listConnectedChannelsInputSchemaSuite = {
  testFile: 'test/unit/tools/listConnectedChannels/schema/inputSchema.test.ts',
  cases: {
    empty: {
      id: 'unit.listConnectedChannelsInputSchema.empty',
      title: 'accepts an empty object',
      condition: 'The caller supplies an object without arguments.',
      expectedResult: 'The public schema and Zod accept the object without adding any fields.',
    },
    rejected: {
      id: 'unit.listConnectedChannelsInputSchema.rejected',
      title: 'rejects extra arguments and non-object inputs',
      condition: 'The caller supplies a value other than an empty object.',
      expectedResult: 'The public schema and Zod reject the input.',
      patterns: {
        selection: { label: 'selection', condition: 'The caller supplies an active channel ID.' },
        pagination: {
          label: 'pagination',
          condition: 'The caller supplies a continuation cursor.',
        },
        unknown: { label: 'unknown key', condition: 'The input has an unrelated property.' },
        array: { label: 'array', condition: 'The input is an empty array.' },
        nullInput: { label: 'null', condition: 'The input is null.' },
      },
    },
  },
} as const satisfies CaseSuite
