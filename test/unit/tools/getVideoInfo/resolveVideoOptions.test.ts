import { describe, expect, it } from 'vitest'

import { resolveVideoOptions } from '#src/tools/getVideoInfo/resolveVideoOptions'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { resolveVideoOptionsSuite } from '#test/cases/unit/tools/getVideoInfo/resolveVideoOptions'

const cases = resolveVideoOptionsSuite.cases

describe('resolveVideoOptions', () => {
  // 個別設定が省略されても，動画 1 件分の確定値を返す．
  it.each(
    caseRows(cases.defaults, {
      omitted: undefined,
      emptyObject: {},
    }),
  )('$name', ({ data }) => {
    expect(resolveVideoOptions(data)).toEqual({ descriptionMaxChars: 500, tags: false })
  })

  // 共通指定は，各入力で省略された項目へ継承する．
  it.each(
    caseRows(cases.inheritsGlobal, {
      omitted: undefined,
      emptyObject: {},
    }),
  )('$name', ({ data }) => {
    expect(resolveVideoOptions(data, { descriptionMaxChars: 800, tags: true })).toEqual({
      descriptionMaxChars: 800,
      tags: true,
    })
  })

  // 小さい上限や 0・-1・false も明示指定であり，共通設定より優先する．
  it.each(
    caseRows(cases.localOverrides, {
      omittedDescription: 0,
      fullDescription: -1,
      smallerLimit: 100,
    }),
  )('$name', ({ data: descriptionMaxChars }) => {
    const result = resolveVideoOptions(
      { descriptionMaxChars, tags: false },
      { descriptionMaxChars: 1000, tags: true },
    )

    expect(result).toEqual({ descriptionMaxChars, tags: false })
  })

  // 説明文とタグを，項目ごとに独立して解決する．
  it.each(
    caseRows(cases.independentFields, {
      localDescription: {
        local: { descriptionMaxChars: 0 },
        global: { tags: true },
        expected: { descriptionMaxChars: 0, tags: true },
      },
      localTags: {
        local: { tags: false },
        global: { descriptionMaxChars: -1, tags: true },
        expected: { descriptionMaxChars: -1, tags: false },
      },
    }),
  )('$name', ({ data: { local, global, expected } }) => {
    expect(resolveVideoOptions(local, global)).toEqual(expected)
  })

  it(caseTitle(cases.preservesInputs), () => {
    const localOptions = Object.freeze({ descriptionMaxChars: 0 })
    const globalOptions = Object.freeze({ descriptionMaxChars: 800, tags: true, language: 'ja' })

    const first = resolveVideoOptions(localOptions, globalOptions)
    const second = resolveVideoOptions(localOptions, globalOptions)

    // language は要求全体の設定なので，確定値へ含めない．
    expect(first).toEqual({ descriptionMaxChars: 0, tags: true })
    expect(first).not.toBe(second)
    expect(localOptions).toEqual({ descriptionMaxChars: 0 })
    expect(globalOptions).toEqual({ descriptionMaxChars: 800, tags: true, language: 'ja' })
  })
})
