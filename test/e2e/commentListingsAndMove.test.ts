import { mkdtempDisposable } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, it } from 'vitest'

import { commentListingsAndMoveSuite } from '#test/cases/e2e/commentListingsAndMove'
import { caseRows } from '#test/cases/helpers'
import { exerciseCommentListings } from '#test/helpers/exerciseCommentListings'
import {
  exerciseMovePlaylistItem,
  expectFinalMoveRequests,
} from '#test/helpers/exerciseMovePlaylistItem'
import { playlistProtocols, runPlaylistMcpScenario } from '#test/helpers/runPlaylistMcpScenario'

const { cases } = commentListingsAndMoveSuite

describe('comment listings and playlist item moves over MCP', () => {
  it.each(caseRows(cases.comments, playlistProtocols))(
    '$name',
    async ({ data: protocol }) => {
      await using directory = await mkdtempDisposable(join(tmpdir(), 'youtube-comments-e2e-'))
      await runPlaylistMcpScenario(
        protocol,
        directory.path,
        exerciseCommentListings,
        'commentListings',
      )
    },
    30_000,
  )

  it.each(caseRows(cases.move, playlistProtocols))(
    '$name',
    async ({ data: protocol }) => {
      await using directory = await mkdtempDisposable(join(tmpdir(), 'youtube-move-e2e-'))
      await runPlaylistMcpScenario(
        protocol,
        directory.path,
        exerciseMovePlaylistItem,
        'movePlaylistItem',
      )
      await expectFinalMoveRequests(join(directory.path, 'requests.jsonl'))
    },
    30_000,
  )
})
