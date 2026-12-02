import type { CaseSuite } from '#test/cases/types'

/** Exercise ordered writes, item outcomes, and operation-wide stops in the video addition handler. */
export const handleAddVideosToPlaylistSuite = {
  testFile: 'test/unit/tools/addVideosToPlaylist/handleAddVideosToPlaylist.test.ts',
  cases: {
    ordered: {
      id: 'unit.handleAddVideosToPlaylist.ordered',
      title: 'adds each original reference in order on one selected channel',
      condition:
        'The verified destination has a playlist URL with an extra parameter. A short URL repeats the first video.',
      expectedResult:
        'Obtains write access and confirms the normalized destination once. Awaits each insertion before starting the next, passes the same channel and signal, and returns distinct item IDs in input order with the canonical URL.',
      patterns: {
        owned: {
          label: 'user-created playlist',
          condition: 'The confirmed ID is for a user-created playlist.',
        },
        liked: {
          label: 'Liked videos',
          condition: 'The confirmed ID is for the selected channel’s Liked videos playlist.',
        },
      },
    },
    invalidDestination: {
      id: 'unit.handleAddVideosToPlaylist.invalidDestination',
      title: 'rejects an invalid destination before obtaining write access',
      condition: 'The destination cannot be normalized to a playlist ID.',
      expectedResult:
        'Returns ok: false with error 2007 and no data property. Skips authorization, destination verification and every insert.',
    },
    preparationFailure: {
      id: 'unit.handleAddVideosToPlaylist.preparationFailure',
      title: 'reports all inputs as unsent after preparation fails',
      condition:
        'The input contains an invalid video and a valid video, with a normalized destination.',
      expectedResult:
        'Returns ok: false with the original AppError. The body contains the destination, its URL and both inputs as notExecuted with null item errors. Only the public code and message appear in stopReason. Sends no video.',
      patterns: {
        authorization: {
          label: 'write access denied',
          condition: 'Authorization fails before the ownership check.',
        },
        target: {
          label: 'target unavailable',
          condition: 'Write access succeeds, but target verification fails.',
        },
      },
    },
    videoFailures: {
      id: 'unit.handleAddVideosToPlaylist.videoFailures',
      title: 'continues after local and remote video failures',
      condition:
        'The first reference is invalid, the second is rejected by YouTube with video scope, and the third succeeds.',
      expectedResult:
        'Returns ok: true with every input and its individual result in order and a null stopReason. Sends only the two valid references.',
    },
    allFailed: {
      id: 'unit.handleAddVideosToPlaylist.allFailed',
      title: 'finishes without a stop reason when all videos are invalid',
      condition: 'Both input occurrences contain the same empty string.',
      expectedResult:
        'Returns ok: true with two failed rows, each with error 2001, and a null stopReason. Does not submit an insert.',
    },
    stopped: {
      id: 'unit.handleAddVideosToPlaylist.stopped',
      title: 'preserves completed items and stops processing after an operation failure',
      condition: 'One video was added before the second input stopped the operation.',
      expectedResult:
        'Returns ok: false with the original AppError, even when the last input stops the operation. The body retains the added item and the public stopReason. The stopped item carries the public error for failed or unconfirmed, or a null error for notExecuted. Any remaining inputs stay notExecuted and no further insert is sent.',
      patterns: {
        rejected: {
          label: 'rejected with remaining inputs',
          condition: 'The second insert is rejected by the playlist.',
        },
        rejectedLast: {
          label: 'last insert rejected',
          condition: 'The final insert is rejected by the playlist.',
        },
        unconfirmed: {
          label: 'uncertain with remaining inputs',
          condition: 'The result of the second insert is unknown.',
        },
        unconfirmedLast: {
          label: 'last insert uncertain',
          condition: 'The result of the final insert is unknown.',
        },
        unsent: {
          label: 'stopped before dispatch',
          condition: 'The channel changes before dispatching the second input.',
        },
        unsentLast: {
          label: 'stopped before final dispatch',
          condition: 'The channel changes before dispatching the final input.',
        },
      },
    },
    runnerAllVideoFailures: {
      id: 'unit.handleAddVideosToPlaylist.runnerAllVideoFailures',
      title: 'reports MCP success when all rejections apply to individual videos',
      condition: 'runTool executes the addition handler and every video is rejected individually.',
      expectedResult:
        'Returns isError: false with all failed items in input order and a null stopReason. The structured result and JSON text contain the same body.',
    },
    runnerFinalStop: {
      id: 'unit.handleAddVideosToPlaylist.runnerFinalStop',
      title: 'returns the partial result and logs the unconfirmed final write once',
      condition:
        'runTool executes the addition handler. An earlier video was added and the final write has an unconfirmed outcome with error 3304.',
      expectedResult:
        'Returns isError: true with the earlier added item, the final unconfirmed item and the public stopReason in both structuredContent and JSON text. Logs one failed completion at warn level with the original AppError.',
    },
    runnerInvalidDestination: {
      id: 'unit.handleAddVideosToPlaylist.runnerInvalidDestination',
      title: 'returns the public error text for an invalid destination through MCP',
      condition:
        'runTool executes the addition handler with a destination that cannot be normalized.',
      expectedResult:
        'Returns isError: true and only the public message with code 2007 as text. The response has no structuredContent.',
    },
    cancelled: {
      id: 'unit.handleAddVideosToPlaylist.cancelled',
      title: 'propagates the cancellation reason and stops processing',
      condition:
        'The request is cancelled before processing or while a dependency resolves normally.',
      expectedResult:
        'Rejects with the original reason and skips every following dependency and video.',
      patterns: {
        before: {
          label: 'before authorization',
          condition: 'The signal is already aborted.',
        },
        authorization: {
          label: 'during authorization',
          condition: 'The signal is aborted while write access is obtained.',
        },
        target: {
          label: 'during destination verification',
          condition: 'The signal is aborted while the target is verified.',
        },
        insert: {
          label: 'during insertion',
          condition: 'The signal is aborted before the first item result reaches the handler.',
        },
      },
    },
    unexpected: {
      id: 'unit.handleAddVideosToPlaylist.unexpected',
      title: 'propagates an unexpected dependency error',
      condition: 'A dependency rejects its promise with an unexpected error.',
      expectedResult: 'Rejects with that same exception and starts no further work.',
      patterns: {
        authorization: {
          label: 'during authorization',
          condition: 'The authorization provider throws.',
        },
        target: {
          label: 'during destination verification',
          condition: 'The target check throws.',
        },
        insert: {
          label: 'during insertion',
          condition: 'The first insert throws.',
        },
      },
    },
  },
} as const satisfies CaseSuite
