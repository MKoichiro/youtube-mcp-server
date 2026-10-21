import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { caseRows, caseTitle, listCases } from '../../cases/helpers.ts'
import { testCases } from '../../cases/index.ts'
import type { CaseCatalog, CaseGroup } from '../../cases/types.ts'
import { caseCatalogSuite } from '../../cases/unit/cases/catalog.ts'

const cases = caseCatalogSuite.cases

// 実際の定義を流用せず，対応付けと説明の展開を確認するための小さな入力を用意する．
const group = {
  id: 'example.conversion',
  title: 'converts a value',
  condition: 'A value is provided.',
  expectedResult: 'The value is converted.',
  patterns: {
    first: { label: 'first value', condition: 'The first value is selected.' },
    second: {
      label: 'second value',
      condition: 'The second value is selected.',
      expectedResult: 'The second value is preserved.',
    },
  },
} as const satisfies CaseGroup

const singleGroup = {
  ...group,
  patterns: { first: group.patterns.first },
} as const satisfies CaseGroup

describe('case catalog', () => {
  // 並び順を逆転し，位置による誤結合を防ぐ．元のデータ・説明も変更しない．
  it(caseTitle(cases.joinsByKey), () => {
    const first = Object.freeze({ input: 'first', expected: 1 })
    const second = Object.freeze({ input: 'second', expected: 2 })
    const data = Object.freeze({ second, first })
    const original = structuredClone(group)
    const rows = caseRows(group, data)

    expect(rows.map(({ name }) => name)).toEqual([
      '[example.conversion.first] converts a value: first value',
      '[example.conversion.second] converts a value: second value',
    ])
    expect(rows[0]?.data).toBe(first)
    expect(rows[1]?.data).toBe(second)
    expect(rows.map(({ definition }) => definition)).toEqual([
      {
        id: 'example.conversion.first',
        title: 'converts a value: first value',
        condition: 'A value is provided. The first value is selected.',
        expectedResult: 'The value is converted.',
      },
      {
        id: 'example.conversion.second',
        title: 'converts a value: second value',
        condition: 'A value is provided. The second value is selected.',
        expectedResult: 'The second value is preserved.',
      },
    ])
    expect(group).toEqual(original)
    expect(Object.keys(data)).toEqual(['second', 'first'])
  })

  // undefined は正当なテスト入力になり得るため，値ではなくキーの有無で判定する．
  it(caseTitle(cases.preservesUndefined), () => {
    const rows = caseRows(singleGroup, { first: undefined })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveProperty('data', undefined)
  })

  // 型の不一致を検出するとともに，型チェック外の入力にも同じ不一致を報告する．
  it(caseTitle(cases.rejectsMissingKeys), () => {
    const invalidCall = () => {
      // @ts-expect-error -- 宣言済みの first が欠落していることを型でも検出する．
      return caseRows(singleGroup, {})
    }
    expect(invalidCall).toThrow('missing [first]; extra []')
  })

  // 余分な行を黙って捨てると，検証したつもりのパターンが実行されないため拒否する．
  it(caseTitle(cases.rejectsExtraKeys), () => {
    const invalidCall = () => {
      // @ts-expect-error -- 未定義の extra をパターンとして追加することはできない．
      return caseRows(singleGroup, { first: 1, extra: 2 })
    }
    expect(invalidCall).toThrow('missing []; extra [extra]')
  })

  // 継承プロパティがあっても，実行データの明示的な定義漏れを補完しない．
  it(caseTitle(cases.rejectsInheritedKeys), () => {
    const data = Object.create({ first: 1 }) as { first: number }
    expect(() => caseRows(singleGroup, data)).toThrow('missing [first]; extra []')
  })

  // describe.each に対応する階層があっても，パターン単位の一覧として取り出せる．
  it(caseTitle(cases.listsNestedCases), () => {
    const standalone = {
      id: 'example.standalone',
      title: 'preserves a value',
      condition: 'A value is provided.',
      expectedResult: 'The same value is returned.',
    }
    const catalog = {
      example: {
        testFile: 'test/example.test.ts',
        cases: { standalone, nested: { conversion: group } },
      },
    } satisfies CaseCatalog
    const rows = listCases(catalog)

    expect(rows.map(({ id }) => id)).toEqual([
      'example.standalone',
      'example.conversion.first',
      'example.conversion.second',
    ])
    expect(rows[0]).toEqual({ ...standalone, testFile: 'test/example.test.ts' })
    expect(rows[1]).toEqual({
      id: 'example.conversion.first',
      title: 'converts a value: first value',
      condition: 'A value is provided. The first value is selected.',
      expectedResult: 'The value is converted.',
      testFile: 'test/example.test.ts',
    })
    expect(rows[2]?.expectedResult).toBe('The second value is preserved.')
    expect(rows.every((row) => row.testFile === 'test/example.test.ts')).toBe(true)
    expect(rows.every((row) => !Object.hasOwn(row, 'data'))).toBe(true)
  })

  // ヘルパーの戻り値だけでなく，Vitest に登録された名前の省略も検出する．
  // it.each の置換値が途中で切られると，結果を固定 ID で照合できなくなる．
  it.each(caseRows(cases.fullParameterizedTitle, { longNamedPattern: undefined }))(
    '$name',
    ({ name, definition }) => {
      expect(definition.id.length).toBeGreaterThan(40)
      expect(expect.getState().currentTestName?.endsWith(name)).toBe(true)
    },
  )

  // 一覧と実行結果の対応に使う ID，説明の欠落，参照先の移動忘れを検出する．
  it(caseTitle(cases.validatesCatalog), () => {
    const ids: string[] = []
    for (const [category, catalog] of Object.entries(testCases)) {
      const rows = listCases(catalog)
      expect(rows.length).toBeGreaterThan(0)
      for (const row of rows) {
        ids.push(row.id)
        expect(row.id).toMatch(new RegExp(`^${category}\\.[A-Za-z0-9_.-]+$`))
        for (const text of [row.title, row.condition, row.expectedResult]) {
          expect(text.trim().length).toBeGreaterThan(0)
          expect(text).not.toMatch(/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u)
        }
        expect(row.testFile.startsWith(`test/${category}/`)).toBe(true)
        const path = fileURLToPath(new URL(`../../../${row.testFile}`, import.meta.url))
        expect(existsSync(path), row.testFile).toBe(true)
      }
    }
    expect(new Set(ids).size).toBe(ids.length)
  })
})
