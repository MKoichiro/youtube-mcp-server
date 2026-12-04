import type { CaseSuite } from '#test/cases/types'

/** Classify the HTTP evidence for one dispatched playlist update or deletion. */
export const classifyPlaylistManagementResponseSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/classifyPlaylistManagementResponse.test.ts',
  cases: {
    deletion: {
      id: 'unit.classifyPlaylistManagementResponse.deletion',
      title: 'identifies the deleted resource from its method and HTTP 204',
      condition: 'The transport reports that HTTP 204 was received without a body.',
      expectedResult:
        'Returns only the confirmed outcome for the resource that the method deletes.',
      patterns: {
        item: {
          label: 'one playlist item',
          condition: 'The server received playlistItems.delete.',
        },
        playlist: {
          label: 'the playlist itself',
          condition: 'The server received playlists.delete.',
        },
      },
    },
    updated: {
      id: 'unit.classifyPlaylistManagementResponse.updated',
      title: 'confirms the ID and values sent in the update',
      condition: 'YouTube returns a parsed HTTP 200 response to playlists.update.',
      expectedResult: 'Returns only the updated outcome.',
      patterns: {
        complete: {
          label: 'all submitted values match',
          condition:
            'The response echoes the ID, title, description, language, privacy and podcast settings.',
        },
        minimal: {
          label: 'only ID and title sent',
          condition: 'Both the request and the response omit the optional values.',
        },
        extraFields: {
          label: 'additional read-only fields',
          condition:
            'The request sends only the ID and title. The response also has a resource tag and localized display title.',
        },
        cleared: {
          label: 'explicit empty description',
          condition:
            'The request clears the description and the response includes an empty string.',
        },
        clearedMissing: {
          label: 'cleared description absent',
          condition: 'The request clears the description and the response omits it.',
        },
        switched: {
          label: 'complete language switch',
          condition:
            'Japanese is now the original. The response includes its matching display row and the former English original as a translation.',
        },
        clearedTranslation: {
          label: 'explicit clear after switching languages',
          condition:
            'The edit explicitly clears the former original language. Its returned translation row keeps the title and omits the description.',
        },
        privacyOnly: {
          label: 'privacy submitted without a podcast setting',
          condition: 'Privacy matches and the response supplies an additional podcast setting.',
        },
      },
    },
    unverifiedUpdate: {
      id: 'unit.classifyPlaylistManagementResponse.unverifiedUpdate',
      title: 'requires evidence for every submitted update field',
      condition: 'YouTube returns HTTP 200 with a parsed body.',
      expectedResult: 'Returns only unconfirmed and the playlists.update method.',
      patterns: {
        nullBody: { label: 'null body', condition: 'The response contains JSON null.' },
        missingId: { label: 'ID absent', condition: 'The response omits the playlist ID.' },
        differentId: {
          label: 'ID differs',
          condition: 'The response refers to a different playlist.',
        },
        missingSnippet: {
          label: 'snippet absent',
          condition: 'The response provides an ID without a snippet.',
        },
        missingTitle: { label: 'title absent', condition: 'The response snippet omits the title.' },
        nullTitle: { label: 'title is null', condition: 'The response snippet has a null title.' },
        trimmedTitle: {
          label: 'title whitespace changed',
          condition: 'The returned title omits the original surrounding spaces.',
        },
        missingDescription: {
          label: 'nonempty description absent',
          condition: 'The response omits a submitted nonempty description.',
        },
        changedDescription: {
          label: 'description changed',
          condition: 'The returned description omits the submitted line break.',
        },
        clearedNull: {
          label: 'cleared description returned as null',
          condition:
            'The submitted description is an empty string and the returned description is null.',
        },
        uncleared: {
          label: 'description still present',
          condition: 'The request clears the description but the response contains its old value.',
        },
        extraDescription: {
          label: 'unexpected description',
          condition:
            'The request omits the description but the response adds an empty description.',
        },
        extraDefaultLanguage: {
          label: 'unexpected default language',
          condition: 'The request omits the default language but the response adds one.',
        },
        preservedEmpty: {
          label: 'preserved empty description absent',
          condition:
            'An empty original description was submitted without an explicit clear. The response omits the description.',
        },
        missingPrevious: {
          label: 'former original missing',
          condition:
            'The response includes a display row for the new original but omits the former original translation.',
        },
        staleOriginalCopy: {
          label: 'outdated original display row',
          condition:
            'The new original snippet and the translations match, but the optional display row contains the former original text.',
        },
        duplicateLanguage: {
          label: 'duplicate returned language',
          condition:
            'The response repeats the same translation under two keys differing only in case.',
        },
        preservedTranslation: {
          label: 'preserved translation description absent',
          condition:
            'Only the original language changed. The former original translation lost its empty description.',
        },
        missingLanguage: {
          label: 'language absent',
          condition: 'The response omits the submitted default language.',
        },
        changedLanguage: {
          label: 'language changed',
          condition: 'The response returns a different default language.',
        },
        missingStatus: {
          label: 'status absent',
          condition: 'The update includes a status part and the response omits it.',
        },
        nullStatus: {
          label: 'status is null',
          condition: 'The update includes a status part and the response sets status to null.',
        },
        differentPrivacy: {
          label: 'privacy differs',
          condition: 'The response returns a different privacy value.',
        },
        missingPrivacy: {
          label: 'privacy absent',
          condition: 'The response omits privacy from a submitted status part.',
        },
        missingPodcast: {
          label: 'podcast setting absent',
          condition: 'The response omits the submitted podcast setting.',
        },
        changedPodcast: {
          label: 'podcast setting differs',
          condition: 'The returned podcast setting differs from the submitted value.',
        },
      },
    },
    rejected: {
      id: 'unit.classifyPlaylistManagementResponse.rejected',
      title: 'retains the operation and HTTP evidence of a definite refusal',
      condition: 'YouTube returns a 4xx response other than HTTP 408.',
      expectedResult:
        'Returns rejected with method, status and parsed body, or an explicitly undefined body when unreadable.',
      patterns: {
        lowerBound: {
          label: 'HTTP 400',
          condition: 'The playlist update receives a 400 response with a Google error body.',
        },
        itemNotFound: {
          label: 'item no longer present',
          condition:
            'The item deletion receives HTTP 404 with a reason identifying the missing item.',
        },
        nullBody: {
          label: 'JSON null on refusal',
          condition: 'The playlist deletion receives HTTP 403 with parsed JSON null.',
        },
        unreadable: {
          label: 'unreadable refusal body',
          condition:
            'The playlist deletion receives HTTP 404 and the response body cannot be parsed.',
        },
        deadlineAfterStatus: {
          label: 'deadline after a conflict status',
          condition: 'YouTube returns HTTP 412 for the update before the response body times out.',
        },
        upperBound: {
          label: 'HTTP 499',
          condition: 'The item deletion receives the final status in the 4xx range.',
        },
      },
    },
    unconfirmed: {
      id: 'unit.classifyPlaylistManagementResponse.unconfirmed',
      title: 'preserves uncertainty after dispatch',
      condition: 'The transport observation cannot confirm the requested change.',
      expectedResult:
        'Returns only unconfirmed and the original method, with no transport cause or upstream body.',
      patterns: {
        noContentUpdate: {
          label: 'update returned HTTP 204',
          condition: 'The update received no response body to verify.',
        },
        createdStatus: {
          label: 'matching resource with HTTP 201',
          condition:
            'The response matches the submitted resource but the update returned HTTP 201.',
        },
        itemWithBody: {
          label: 'item delete returned HTTP 200',
          condition: 'The item deletion returns a JSON object with HTTP 200.',
        },
        playlistWithBody: {
          label: 'playlist delete returned HTTP 200',
          condition: 'The playlist deletion returns HTTP 200 and JSON null.',
        },
        brokenSuccess: {
          label: 'invalid HTTP 200 update body',
          condition: 'The updated resource cannot be parsed after receiving HTTP 200.',
        },
        expired204: {
          label: 'deadline before observing a complete HTTP 204',
          condition:
            'The item deletion receives status 204 but the transport reports an expired deadline.',
        },
        redirect: {
          label: 'redirect after dispatch',
          condition: 'The playlist deletion receives HTTP 307.',
        },
        requestTimeout: {
          label: 'HTTP 408 with details',
          condition: 'The item deletion receives a parseable refusal body with HTTP 408.',
        },
        unreadable408: {
          label: 'unreadable HTTP 408 body',
          condition: 'The update receives HTTP 408 with an unreadable error body.',
        },
        serverError: {
          label: 'HTTP 500',
          condition: 'The update receives HTTP 500 with what appears to be the submitted resource.',
        },
        disconnect: {
          label: 'no response after dispatch',
          condition: 'The playlist deletion loses its connection before receiving an HTTP status.',
        },
        deadline: {
          label: 'request deadline before response',
          condition: 'The item deletion reaches its deadline before receiving an HTTP status.',
        },
      },
    },
  },
} as const satisfies CaseSuite
