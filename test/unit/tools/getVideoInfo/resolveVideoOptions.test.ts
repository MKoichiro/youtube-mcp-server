import { describe, expect, it } from 'vitest'

import { resolveVideoOptions } from '#src/tools/getVideoInfo/resolveVideoOptions'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { resolveVideoOptionsSuite } from '#test/cases/unit/tools/getVideoInfo/resolveVideoOptions'

const cases = resolveVideoOptionsSuite.cases

describe('resolveVideoOptions', () => {
  // Resolve options for a single video even when local settings are omitted.
  it.each(
    caseRows(cases.defaults, {
      omitted: undefined,
      emptyObject: {},
    }),
  )('$name', ({ data }) => {
    expect(resolveVideoOptions(data)).toEqual({ descriptionMaxChars: 500, tags: false })
  })

  // Inherit shared options for individual fields omitted by an input.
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

  // Give explicit small limits, zero, -1 and false precedence over shared options.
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

  // Resolve description and tag options independently.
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

    // Keep the request-wide language out of resolved per-video options.
    expect(first).toEqual({ descriptionMaxChars: 0, tags: true })
    expect(first).not.toBe(second)
    expect(localOptions).toEqual({ descriptionMaxChars: 0 })
    expect(globalOptions).toEqual({ descriptionMaxChars: 800, tags: true, language: 'ja' })
  })
})
