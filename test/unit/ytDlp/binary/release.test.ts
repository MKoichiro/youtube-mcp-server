import { describe, expect, it } from 'vitest'

import { getYtDlpRelease } from '#src/ytDlp/binary/release'
import { caseRows } from '#test/cases/helpers'
import { ytDlpReleaseSuite } from '#test/cases/unit/ytDlp/binary/release'

describe('getYtDlpRelease', () => {
  it.each(
    caseRows(ytDlpReleaseSuite.cases.pinnedAsset, {
      linux: {
        fileName: 'yt-dlp_linux',
        sha256: '767ba9dce7052aa196f8b12652f433d76de128ba168966fa84b6394d5e6c6795',
      },
      windowsArm: {
        fileName: 'yt-dlp_arm64.exe',
        sha256: '0066dbac3c124028e2dcae2a197fccee33cd91f456313d24f7af89fd54590e98',
      },
    } as const),
  )('$name', ({ data: { fileName, sha256 } }) => {
    // Check the pinned version and verification values against published distribution information.
    expect(getYtDlpRelease(fileName)).toEqual({
      version: '2026.10.26',
      fileName,
      sha256,
      downloadUrl: `https://github.com/yt-dlp/yt-dlp/releases/download/2026.10.26/${fileName}`,
    })
  })
})
