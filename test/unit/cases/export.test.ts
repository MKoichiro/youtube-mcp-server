import { describe, expect, it } from 'vitest'
import { renderCaseTables } from '../../../scripts/test-cases/render.ts'
import { caseTitle, listCases } from '../../cases/helpers.ts'
import { testCases } from '../../cases/index.ts'
import type { ListedCase } from '../../cases/types.ts'
import { caseExportSuite } from '../../cases/unit/cases/export.ts'

const cases = caseExportSuite.cases
const columns = ['ID', 'Name', 'Condition', 'Expected result', 'Test file']
const csvHeader = '"ID","Name","Condition","Expected result","Test file"\r\n'

// 読み戻しは，出力側の変換関数を再利用せず，表の形式だけを解釈する．
// CSV の改行入りセルを split('\n') で分割するとレコード数を誤るため，
// 二重引用符で囲まれた一つのセルを読み切ってから区切り文字を判定する．
const readCsv = (csv: string): string[][] => {
  const records: string[][] = []
  let record: string[] = []
  let end = 0
  for (const match of csv.matchAll(/"((?:[^"]|"")*)"(,|\r\n)/gy)) {
    const [, raw, delimiter] = match
    if (raw === undefined) throw new Error('CSV capture is missing')
    record.push(raw.replace(/""/g, '"'))
    end = match.index + match[0].length
    if (delimiter === '\r\n') {
      records.push(record)
      record = []
    }
  }
  // sticky フラグ y で連続して読み，未解釈の接頭辞・末尾や不完全な行も検出する．
  expect(end).toBe(csv.length)
  expect(record).toEqual([])
  return records
}

// 表の両端と区切り行を検査してから，各セルの表示文字を復元する．
// 数値参照の復元は一度だけ行い，元から書かれた &#124; などを再解釈しない．
const readMarkdown = (markdown: string): string[][] => {
  expect(markdown.endsWith('\n')).toBe(true)
  const lines = markdown.slice(0, -1).split('\n')
  expect(lines[1]).toMatch(/^\|(?: :?-{3,}:? \|){5}$/)
  return lines
    .filter((_, index) => index !== 1)
    .map((line) => {
      expect(line.startsWith('| ')).toBe(true)
      expect(line.endsWith(' |')).toBe(true)
      return line
        .slice(2, -2)
        .split(' | ')
        .map((cell) =>
          cell
            .replace(/<br>/g, '\n')
            .replace(/&#(\d+);/g, (_, digits: string) => String.fromCodePoint(Number(digits))),
        )
    })
}

const sample: ListedCase = {
  id: 'example.second',
  title: 'Second name',
  condition: 'Second condition',
  expectedResult: 'Second expectation',
  testFile: 'test/second.test.ts',
}

describe('case table export', () => {
  // ID の大小と逆順で渡し，出力処理が勝手にソートしないことも確認する．
  it(caseTitle(cases.columnsAndOrder), () => {
    const rows: ListedCase[] = [
      sample,
      {
        id: 'example.first',
        title: 'First name',
        condition: 'First condition',
        expectedResult: 'First expectation',
        testFile: 'test/first.test.ts',
      },
    ]
    const output = renderCaseTables(rows)
    const expected = [
      columns,
      [
        'example.second',
        'Second name',
        'Second condition',
        'Second expectation',
        'test/second.test.ts',
      ],
      ['example.first', 'First name', 'First condition', 'First expectation', 'test/first.test.ts'],
    ]

    expect(readMarkdown(output.markdown)).toEqual(expected)
    expect(readCsv(output.csv)).toEqual(expected)
  })

  // GFM の表区切りだけでなく，強調・リンク・HTML として解釈される文字も対象とする．
  // 既存の文字参照と <br> は文字列として残し，入力の改行だけを表示用の <br> にする．
  it(caseTitle(cases.markdownEscaping), () => {
    const title = '& < > \\ | ` * _ [ ] ~ &#124; <br>\r\nnext\rlast\nend'
    const output = renderCaseTables([{ ...sample, title }])

    expect(output.markdown.split('\n')[2]).toBe(
      '| example.second | &#38; &#60; &#62; &#92; &#124; &#96; &#42; &#95; &#91; &#93; &#126; &#38;#124; &#60;br&#62;<br>next<br>last<br>end | Second condition | Second expectation | test/second.test.ts |',
    )
    expect(readMarkdown(output.markdown)[1]?.[1]).toBe(
      '& < > \\ | ` * _ [ ] ~ &#124; <br>\nnext\nlast\nend',
    )
  })

  // 引用符・カンマ・セル内改行を含む文字列も，一つのセルとして往復できることを検証する．
  // 改行コードは CSV セル内では保持し，レコード区切りにだけ CRLF を使う．
  it(caseTitle(cases.csvQuoting), () => {
    const row: ListedCase = {
      id: '',
      title: 'A, "quoted" value',
      condition: 'first\r\nsecond\rthird\nfourth',
      expectedResult: '日本語 😀',
      testFile: 'test/example.test.ts',
    }
    const output = renderCaseTables([row])

    expect(output.csv).toBe(
      csvHeader +
        '"","A, ""quoted"" value","first\r\nsecond\rthird\nfourth","日本語 😀","test/example.test.ts"\r\n',
    )
    expect(readCsv(output.csv)).toEqual([
      columns,
      [
        '',
        'A, "quoted" value',
        'first\r\nsecond\rthird\nfourth',
        '日本語 😀',
        'test/example.test.ts',
      ],
    ])
  })

  // テストが存在しない分類でも，表として開けるヘッダーを出力する．
  it(caseTitle(cases.emptyList), () => {
    const output = renderCaseTables([])
    expect(readMarkdown(output.markdown)).toEqual([columns])
    expect(output.csv).toBe(csvHeader)
  })

  // 配列だけでなく各説明オブジェクトも凍結し，ソートや文字列の書き換えを検出する．
  it(caseTitle(cases.immutableInput), () => {
    const rows = Object.freeze([Object.freeze({ ...sample, title: '*literal*' })])
    const original = structuredClone(rows)
    const output = renderCaseTables(rows)

    expect(rows).toEqual(original)
    expect(renderCaseTables(rows)).toEqual(output)
  })

  // 小さな例だけでは捉えにくい実定義の文字・説明量を含め，全分類を往復させる．
  // 件数だけでなく全列を比較するため，期待結果の欠落や列の入れ違いも検出できる．
  it(caseTitle(cases.catalogRoundTrip), () => {
    for (const catalog of Object.values(testCases)) {
      const rows = listCases(catalog)
      const output = renderCaseTables(rows)
      const expected = [
        columns,
        ...rows.map((row) => [row.id, row.title, row.condition, row.expectedResult, row.testFile]),
      ]

      expect(readCsv(output.csv)).toEqual(expected)
      // Markdown は改行の表現だけを統一する．CSV では元の改行を保持して比較済み．
      expect(readMarkdown(output.markdown)).toEqual(
        expected.map((row) => row.map((cell) => cell.replace(/\r\n|\r/g, '\n'))),
      )
    }
  })
})
