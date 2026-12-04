import type { CaseSuite } from '#test/cases/types'

/** Verify the conditional playlist update through the OAuth SDK and its HTTP transport. */
export const updatePlaylistSuite = {
  testFile: 'test/integration/youtubeDataApi/playlists/updatePlaylist.test.ts',
  cases: {
    write: {
      id: 'integration.updatePlaylist.write',
      title: 'sends one conditional update for the selected playlist',
      condition: 'The SDK receives a successful response for the submitted edits.',
      expectedResult:
        'One PUT uses the original OAuth credentials and quoted resource tag, and matching values confirm the update.',
      patterns: {
        rename: {
          label: 'new title',
          condition: 'Only the title changes, preserving the description and language.',
        },
        clear: {
          label: 'clear description',
          condition: 'An empty description is sent and the response omits the cleared field.',
        },
        visibility: {
          label: 'new visibility',
          condition: 'The existing podcast setting is enabled and visibility changes to unlisted.',
        },
        missing: {
          label: 'absent optional values',
          condition:
            'The title and visibility change on a playlist without a description, default language or podcast setting.',
        },
        renameWithTranslations: {
          label: 'rename the original with translations',
          condition:
            'The edit omits the target language and the lookup includes two translations and a copy of the original.',
          expectedResult:
            'The original title changes. Both translations appear in the PUT and the copy of the original is omitted from the dictionary.',
        },
        clearTranslation: {
          label: 'clear a translated description',
          condition:
            'The target language differs in case from its stored key. The response omits the explicitly cleared description.',
          expectedResult:
            'The PUT keeps the stored language key, its title, the original and the other translation. The edit is confirmed.',
        },
        firstTranslation: {
          label: 'assign an original language and add the first translation',
          condition:
            'The original has no language. The edit sets it and provides a title for a new translation.',
          expectedResult:
            'A single PUT preserves the original text, sets its language and adds the translated title without inventing a description.',
        },
        relabelOriginal: {
          label: 'assign an unregistered language to the original',
          condition: 'The new original language has no stored translation.',
          expectedResult:
            'The PUT changes the default language and preserves the original text and both stored translations.',
        },
        swapOriginal: {
          label: 'promote a translation and edit the former original',
          condition:
            'The new original language matches a stored translation and a description targets the former original.',
          expectedResult:
            'The PUT promotes the stored text, moves the old original under its language with the edited description and keeps the other translation.',
        },
        promoteWithoutDescription: {
          label: 'promote a title-only translation',
          condition:
            'The French translation has no description. The response adds an empty string to the new original and its French display row.',
          expectedResult:
            'The PUT omits the French description and keeps the Japanese and English text. The result is updated.',
        },
        restoreWithoutDescription: {
          label: 'move an empty original description back to its translation',
          condition:
            'Japanese becomes the original again. The response omits the empty description from the French translation.',
          expectedResult:
            'The PUT sends an empty French description and restores the Japanese original. The result is updated.',
        },
        translatedVisibility: {
          label: 'change visibility with translations and podcast settings',
          condition:
            'Only visibility changes on a playlist with translations and an enabled podcast setting.',
          expectedResult:
            'The PUT includes snippet, localizations and status, preserving all text and the podcast setting.',
        },
      },
    },
    notSent: {
      id: 'integration.updatePlaylist.notSent',
      title: 'stops before the SDK sends an invalid edit',
      condition:
        'The text cannot be prepared from the edit and the playlist returned by the lookup.',
      expectedResult: 'Returns notExecuted and the HTTP transport receives no request.',
      patterns: {
        newTranslationNeedsTitle: {
          label: 'missing title for a new translation',
          condition: 'Only a description is provided for an unregistered language.',
          expectedResult: 'Returns incomplete input error 3309 without a PUT.',
        },
        ambiguousTranslation: {
          label: 'ambiguous language in the lookup',
          condition: 'Two stored language keys match the target when case is ignored.',
          expectedResult: 'Returns invalid response error 3006 without a PUT.',
        },
      },
    },
    relabelWithNewTranslation: {
      id: 'integration.updatePlaylist.relabelWithNewTranslation',
      title: 'keeps strict description matching when relabeling and adding a translation',
      condition:
        'A German original is assigned with no German translation in the lookup, and a new Japanese title is added. The response adds an empty description to the original.',
      expectedResult:
        'The PUT omits the original description. An update without a swap returns unconfirmed with error 3304 after one request.',
    },
    lostTranslation: {
      id: 'integration.updatePlaylist.lostTranslation',
      title: 'reports a missing translated row after a description clear',
      condition:
        'The response omits the entire target language after the edit clears only that description.',
      expectedResult:
        'One PUT preserves the translated title in its body. The result is unconfirmed with error 3304 and the SDK does not retry.',
    },
    rejection: {
      id: 'integration.updatePlaylist.rejection',
      title: 'reports the rejection after one conditional update',
      condition: 'YouTube rejects the submitted update.',
      expectedResult: 'Reports failed with the mapped error and makes no further request.',
      patterns: {
        stale: {
          label: 'stale resource tag',
          condition: 'YouTube returns 412 for the original version.',
          expectedResult:
            'Returns conflict 3308 without reading the playlist again or sending another update.',
        },
        details: {
          label: 'invalid details',
          condition: 'YouTube returns invalidPlaylistSnippet and HTTP 400.',
          expectedResult: 'Returns error 3307.',
        },
        title: {
          label: 'title required',
          condition: 'YouTube returns playlistTitleRequired and HTTP 400.',
          expectedResult: 'Returns error 3307.',
        },
        quota: {
          label: 'quota exhausted',
          condition: 'YouTube returns quotaExceeded and HTTP 403.',
          expectedResult: 'Returns quota error 3007.',
        },
      },
    },
    unconfirmed: {
      id: 'integration.updatePlaylist.unconfirmed',
      title: 'reports an unconfirmed update after one submission',
      condition: 'The response does not confirm the requested changes.',
      expectedResult: 'Reports unconfirmed with error 3304 after one conditional PUT.',
      patterns: {
        differentId: {
          label: 'different ID',
          condition: 'The response contains another playlist ID.',
        },
        differentDescription: {
          label: 'different description',
          condition: 'The response contains a description that differs from the preserved value.',
        },
        noContent: {
          label: 'no content',
          condition: 'The response has status 204 without a resource.',
        },
        invalidJson: {
          label: 'invalid JSON',
          condition: 'The response has status 200 with incomplete JSON.',
        },
        server: { label: 'server error', condition: 'The server replies with HTTP 503.' },
      },
    },
    disconnect: {
      id: 'integration.updatePlaylist.disconnect',
      title: 'reports an interrupted transport after dispatch',
      condition: 'The connection fails after the SDK hands the update to the transport.',
      expectedResult: 'Reports unconfirmed with error 3304 after one conditional PUT.',
    },
  },
} as const satisfies CaseSuite
