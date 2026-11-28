import type { CaseSuite } from '#test/cases/types'

/** Connect the Python writer to a test Secret Service on Linux. */
export const wslSecretServiceWriteSuite = {
  testFile: 'test/integration/auth/store/wsl/createWslAuthStoreWriter.test.ts',
  cases: {
    write: {
      id: 'integration.wslSecretService.write',
      title: 'writes the complete record to the previously selected location',
      condition: 'The writer receives a location and a JSON record containing multibyte text.',
      expectedResult:
        'Calls only the expected storage method and reports success, AUTH_STORE_LOCKED (3203) or AUTH_STORE_UNAVAILABLE (3204).',
      patterns: {
        create: { label: 'create', condition: 'No item was found and none now matches.' },
        update: { label: 'update', condition: 'The original item remains the only match.' },
        appeared: {
          label: 'item appeared',
          condition: 'An item now matches a previously empty search.',
        },
        removed: { label: 'item removed', condition: 'The original item no longer exists.' },
        replaced: { label: 'item replaced', condition: 'Only a different item path matches.' },
        duplicate: { label: 'duplicate items', condition: 'Two items match the attributes.' },
        locked: { label: 'locked during update', condition: 'The item locks just before saving.' },
        prompt: {
          label: 'prompt requested',
          condition: 'Creation would require user interaction.',
        },
        truncated: {
          label: 'truncated input',
          condition: 'The input ends before the declared byte length.',
        },
      },
    },
  },
} as const satisfies CaseSuite
