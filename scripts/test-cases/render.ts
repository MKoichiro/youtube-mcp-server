import type { ListedCase } from '../../test/cases/types.ts'

// 列の順序とフィールドの対応を一か所で管理し，両形式で同じ表を生成する．
// Expected result は説明文であり，テストが比較する値や実行時の合否ではない．
const columns = [
  { key: 'id', label: 'ID' },
  { key: 'title', label: 'Name' },
  { key: 'condition', label: 'Condition' },
  { key: 'expectedResult', label: 'Expected result' },
  { key: 'testFile', label: 'Test file' },
] as const satisfies readonly { key: keyof ListedCase; label: string }[]

// 表の区切り・HTML・強調・コードなどとして解釈される記号を，数値文字参照にする．
// 元の文字列に含まれる & も同時に処理するため，既存の文字参照も文字として表示できる．
// 改行用の <br> は最後に挿入し，入力の文字列 "<br>" と区別する．
const markdownCell = (value: string): string =>
  value
    .replace(/[&<>\\|`*_[\]~]/g, (character) => `&#${character.charCodeAt(0)};`)
    .replace(/\r\n|\r|\n/g, '<br>')

// 全セルを引用符で囲むことで，空文字・カンマ・セル内改行も同じ規則で扱う．
// 値そのものは補正せず，CSV の構文として必要な引用符の二重化だけを行う．
const csvCell = (value: string): string => `"${value.replaceAll('"', '""')}"`

/**
 * 展開済みのケース説明から，同じ列・同じ行順の Markdown 表と CSV を生成する．
 *
 * @remarks
 * ファイル出力やテストの起動は行わず，入力の値・配列を変更しない．
 * Markdown ではセル内改行を br 要素へ変換し，CSV では元の改行を保持する．
 * レコード区切りは Markdown が LF，CSV が CRLF．空の一覧にも見出しを付ける．
 * 生成日時を含めないため，同じ説明定義からは同じ文字列を得られる．
 *
 * @param cases - listCases で取得した，パターンごとの説明一覧．
 * @returns BOM を付けず UTF-8 で保存するための，終端改行付きの二つの文字列．
 */
export const renderCaseTables = (
  cases: readonly ListedCase[],
): { markdown: string; csv: string } => {
  const header = columns.map(({ label }) => label)
  const rows = cases.map((row) => columns.map(({ key }) => row[key]))
  const markdownRow = (cells: readonly string[]): string =>
    `| ${cells.map(markdownCell).join(' | ')} |`

  return {
    markdown:
      [markdownRow(header), markdownRow(columns.map(() => '---')), ...rows.map(markdownRow)].join(
        '\n',
      ) + '\n',
    csv: [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n',
  }
}
