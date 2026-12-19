import { mkdtempDisposable } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { commentWritesSuite } from '#test/cases/e2e/commentWrites'
import { caseRows } from '#test/cases/helpers'
import { YTF } from '#test/fixtures/youtube'
import {
  exerciseCommentFailures,
  exerciseCommentWrites,
  expectCommentFailures,
  expectCommentWrites,
} from '#test/helpers/exerciseCommentWrites'
import { playlistProtocols, runPlaylistMcpScenario } from '#test/helpers/runPlaylistMcpScenario'

const { cases } = commentWritesSuite

describe('comment writes over MCP', () => {
  for (const [scenario, exercise, verify] of [
    [cases.writes, exerciseCommentWrites, expectCommentWrites],
    [cases.failures, exerciseCommentFailures, expectCommentFailures],
  ] as const) {
    it.each(caseRows(scenario, playlistProtocols))(
      '$name',
      async ({ data: protocol }) => {
        await using directory = await mkdtempDisposable(join(tmpdir(), 'youtube-comment-writes-'))
        const stderr = await runPlaylistMcpScenario(
          protocol,
          directory.path,
          exercise,
          'commentWrites',
        )
        await verify(join(directory.path, 'requests.jsonl'))
        expect(stderr).toContain('tool.completed')
        for (const marker of [
          'fixture-question',
          'fixture-answer',
          'fixture-returned-answer',
          'fixture-edit-',
          'fixture-stored-name',
          'fixture-secret',
          'fixture-id',
          'fixture-refresh',
          'fixture-write-refresh',
          'playlist-test-write',
          YTF.API_KEY.DUMMY,
          'fixture-private-transport-error',
          'fixture-comment-cancellation',
        ]) {
          expect(stderr).not.toContain(marker)
        }
      },
      30_000,
    )
  }
})
