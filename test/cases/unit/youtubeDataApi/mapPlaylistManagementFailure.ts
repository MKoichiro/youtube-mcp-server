import type { CaseSuite } from '#test/cases/types'

/** Public errors and continuation rules after a playlist management request. */
export const mapPlaylistManagementFailureSuite = {
  testFile: 'test/unit/youtubeDataApi/mapPlaylistManagementFailure.test.ts',
  cases: {
    specific: {
      id: 'unit.mapPlaylistManagementFailure.specific',
      title: 'maps the refusal to its method and affected resource',
      condition: 'An OAuth write receives a status and reason recognized for its method.',
      expectedResult:
        'Returns the method-specific public error and permits continuation only for a single missing item.',
      patterns: {
        unsupportedItem: {
          label: 'unsupported item',
          condition: 'playlistItems.delete receives HTTP 400 with playlistOperationUnsupported.',
          expectedResult: 'Returns 3305 with operation scope.',
        },
        unsupportedPlaylist: {
          label: 'unsupported playlist',
          condition: 'playlists.delete receives HTTP 400 with playlistOperationUnsupported.',
          expectedResult: 'Returns 3305 with operation scope.',
        },
        unsupportedUpdate: {
          label: 'unsupported update',
          condition: 'playlists.update receives HTTP 400 with playlistOperationUnsupported.',
          expectedResult: 'Returns 3305 with operation scope.',
        },
        inaccessibleItems: {
          label: 'inaccessible items',
          condition: 'playlistItems.delete receives HTTP 403 with playlistItemsNotAccessible.',
          expectedResult: 'Returns 3305 with operation scope.',
        },
        forbiddenUpdate: {
          label: 'forbidden update',
          condition: 'playlists.update receives HTTP 403 with playlistForbidden.',
          expectedResult: 'Returns 3305 with operation scope.',
        },
        forbiddenDeletion: {
          label: 'forbidden deletion',
          condition: 'playlists.delete receives HTTP 403 with playlistForbidden.',
          expectedResult: 'Returns 3305 with operation scope.',
        },
        missingDuringUpdate: {
          label: 'missing during update',
          condition: 'playlists.update receives HTTP 404 with playlistNotFound.',
          expectedResult: 'Returns 3305 with operation scope.',
        },
        missingDuringDeletion: {
          label: 'missing during deletion',
          condition: 'playlists.delete receives HTTP 404 with playlistNotFound.',
          expectedResult: 'Returns 3305 with operation scope.',
        },
        missingItem: {
          label: 'missing item',
          condition: 'playlistItems.delete receives HTTP 404 with playlistItemNotFound.',
          expectedResult: 'Returns 3306 with item scope.',
        },
        title: {
          label: 'title',
          condition: 'playlists.update receives HTTP 400 with playlistTitleRequired.',
          expectedResult: 'Returns 3307 with operation scope.',
        },
        snippet: {
          label: 'snippet',
          condition: 'playlists.update receives HTTP 400 with invalidPlaylistSnippet.',
          expectedResult: 'Returns 3307 with operation scope.',
        },
        conflict: {
          label: 'conflict',
          condition: 'playlists.update receives HTTP 412 without any Google reasons.',
          expectedResult: 'Returns 3308 with operation scope.',
        },
      },
    },
    common: {
      id: 'unit.mapPlaylistManagementFailure.common',
      title: 'uses the common HTTP classification when method, status or reason differs',
      condition:
        'The write is refused, but its method, status and reasons do not justify a management-specific error.',
      expectedResult:
        'Returns an operation-scoped HTTP error containing only the observed status in params.',
      patterns: {
        missingItemOnPlaylist: {
          label: 'missing item on playlist',
          condition: 'playlists.delete receives HTTP 404 with playlistItemNotFound.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        missingItemOnUpdate: {
          label: 'missing item on update',
          condition: 'playlists.update receives HTTP 404 with playlistItemNotFound.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        missingPlaylistOnItem: {
          label: 'missing playlist on item',
          condition: 'playlistItems.delete receives HTTP 404 with playlistNotFound.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        itemAccessOnUpdate: {
          label: 'item access on update',
          condition: 'playlists.update receives HTTP 403 with playlistItemsNotAccessible.',
          expectedResult: 'Returns 3009 with operation scope.',
        },
        itemAccessOnPlaylist: {
          label: 'item access on playlist',
          condition: 'playlists.delete receives HTTP 403 with playlistItemsNotAccessible.',
          expectedResult: 'Returns 3009 with operation scope.',
        },
        playlistForbiddenOnItem: {
          label: 'playlist forbidden on item',
          condition: 'playlistItems.delete receives HTTP 403 with playlistForbidden.',
          expectedResult: 'Returns 3009 with operation scope.',
        },
        titleOnPlaylist: {
          label: 'title on playlist',
          condition: 'playlists.delete receives HTTP 400 with playlistTitleRequired.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        snippetOnItem: {
          label: 'snippet on item',
          condition: 'playlistItems.delete receives HTTP 400 with invalidPlaylistSnippet.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        conflictOnItem: {
          label: 'conflict on item',
          condition: 'playlistItems.delete receives HTTP 412 without any Google reasons.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        conflictOnPlaylist: {
          label: 'conflict on playlist',
          condition: 'playlists.delete receives HTTP 412 without any Google reasons.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        missingItemWrongStatus: {
          label: 'missing item wrong status',
          condition: 'playlistItems.delete receives HTTP 400 with playlistItemNotFound.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        missingPlaylistWrongStatus: {
          label: 'missing playlist wrong status',
          condition: 'playlists.delete receives HTTP 403 with playlistNotFound.',
          expectedResult: 'Returns 3009 with operation scope.',
        },
        forbiddenWrongStatus: {
          label: 'forbidden wrong status',
          condition: 'playlists.update receives HTTP 404 with playlistForbidden.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        inaccessibleWrongStatus: {
          label: 'inaccessible wrong status',
          condition: 'playlistItems.delete receives HTTP 404 with playlistItemsNotAccessible.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        unsupportedWrongStatus: {
          label: 'unsupported wrong status',
          condition: 'playlists.delete receives HTTP 403 with playlistOperationUnsupported.',
          expectedResult: 'Returns 3009 with operation scope.',
        },
        snippetWrongStatus: {
          label: 'snippet wrong status',
          condition: 'playlists.update receives HTTP 404 with invalidPlaylistSnippet.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        noReason: {
          label: 'no reason',
          condition: 'playlists.delete receives HTTP 404 with an unreadable body.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        unknownForbidden: {
          label: 'unknown forbidden',
          condition: 'playlists.update receives HTTP 403 with unknownReason.',
          expectedResult: 'Returns 3009 with operation scope.',
        },
        rateStatus: {
          label: 'rate status',
          condition: 'playlistItems.delete receives HTTP 429 with playlistItemNotFound.',
          expectedResult: 'Returns 3011 with operation scope.',
        },
      },
    },
    priority: {
      id: 'unit.mapPlaylistManagementFailure.priority',
      title: 'resolves competing Google reasons before deciding whether to continue',
      condition: 'More than one indication is present in a management rejection.',
      expectedResult: 'Returns one public classification and applies the corresponding scope.',
      patterns: {
        unknownWithItem: {
          label: 'unknown with item',
          condition:
            'playlistItems.delete receives HTTP 404 with playlistItemNotFound and unknownReason.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        playlistWithItem: {
          label: 'playlist with item',
          condition:
            'playlistItems.delete receives HTTP 404 with playlistNotFound and playlistItemNotFound.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        quotaBeforeTarget: {
          label: 'quota before target',
          condition: 'playlists.update receives HTTP 403 with playlistForbidden and quotaExceeded.',
          expectedResult: 'Returns 3007 with operation scope.',
        },
        rateBeforeTarget: {
          label: 'rate before target',
          condition:
            'playlistItems.delete receives HTTP 403 with playlistItemsNotAccessible and rateLimitExceeded.',
          expectedResult: 'Returns 3011 with operation scope.',
        },
        quotaBeforeRate: {
          label: 'quota before rate',
          condition:
            'playlists.delete receives HTTP 403 with rateLimitExceeded and playlistForbidden and quotaExceeded.',
          expectedResult: 'Returns 3007 with operation scope.',
        },
        targetBeforeFields: {
          label: 'target before fields',
          condition:
            'playlists.update receives HTTP 400 with playlistTitleRequired and invalidPlaylistSnippet and playlistOperationUnsupported.',
          expectedResult: 'Returns 3305 with operation scope.',
        },
        titleBeforeSnippet: {
          label: 'title before snippet',
          condition:
            'playlists.update receives HTTP 400 with invalidPlaylistSnippet and playlistTitleRequired.',
          expectedResult: 'Returns 3307 with operation scope.',
        },
      },
    },
    reasonFormats: {
      id: 'unit.mapPlaylistManagementFailure.reasonFormats',
      title: 'combines distinct trusted reasons before granting item scope',
      condition: 'The API rejects playlistItems.delete with HTTP 404.',
      expectedResult: 'Allows continuation only when the missing item is the sole distinct reason.',
      patterns: {
        detailsOnly: {
          label: 'details only',
          condition: 'Only trusted Google ErrorInfo supplies the missing-item reason.',
          expectedResult: 'Returns 3306 with item scope.',
        },
        duplicate: {
          label: 'duplicate',
          condition: 'The same reason occurs twice in errors and once in ErrorInfo.',
          expectedResult: 'Returns 3306 with item scope.',
        },
        otherReasonInDetails: {
          label: 'other reason in details',
          condition: 'A second, distinct reason occurs in ErrorInfo.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        wrongType: {
          label: 'wrong type',
          condition: 'The only reason is in a detail of another type.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        wrongDomain: {
          label: 'wrong domain',
          condition: 'The only reason is in a detail from a different domain.',
          expectedResult: 'Returns 3003 with operation scope.',
        },
        ignoredUntrustedDetails: {
          label: 'ignored untrusted details',
          condition: 'An untrusted detail accompanies a valid reason.',
          expectedResult: 'Returns 3306 with item scope.',
        },
      },
    },
    unconfirmed: {
      id: 'unit.mapPlaylistManagementFailure.unconfirmed',
      title: 'identifies where to verify an unconfirmed write',
      condition: 'Dispatch occurred but the classifier could not confirm success or a refusal.',
      expectedResult:
        'Stops the operation with warning 3304 and identifies where to check on YouTube.',
      patterns: {
        item: {
          label: 'remove an item',
          condition: 'The client should check the target playlist.',
        },
        playlist: {
          label: 'delete a playlist',
          condition: 'The client should check their playlists.',
        },
        update: {
          label: 'edit a playlist',
          condition: 'The client should check the target playlist.',
        },
      },
    },
    serverFailure: {
      id: 'unit.mapPlaylistManagementFailure.serverFailure',
      title: 'retains server-error precedence in the common mapper',
      condition:
        'mapYoutubeApiError receives HTTP 503 with quota, rate and target reasons for a playlist update.',
      expectedResult: 'Returns 3010 with only status 503 in params.',
    },
    failureTypes: {
      id: 'unit.mapPlaylistManagementFailure.failureTypes',
      title: 'accepts only dispatched failures and the OAuth write context',
      condition: 'TypeScript checks the input types of both mappers.',
      expectedResult:
        'Only rejected and unconfirmed management outcomes reach the failure mapper. The direct mapper accepts each management method with OAuth and no page token.',
    },
  },
} as const satisfies CaseSuite
