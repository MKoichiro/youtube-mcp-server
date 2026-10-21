import { describe, expect, it } from 'vitest'
import { redactLogLine } from '../../../lib/logger/redactLogLine.ts'
import { redactLogLineSuite } from '../../cases/unit/lib/redactLogLine.ts'
import { caseTitle } from '../../cases/helpers.ts'

const cases = redactLogLineSuite.cases

describe('redactLogLine', () => {
  // 秘密値がなければ JSON の解析も改行の変更も行わない．
  it(caseTitle(cases.emptySecrets), () => {
    const line = '  not JSON\n\n'
    expect(redactLogLine(line, [])).toBe(line)
  })

  // JSON のエスケープ後の表記ではなく，復号した文字列に含まれる秘密値を伏せる．
  it(caseTitle(cases.escapedSecret), () => {
    const secret = 'KEY_"quoted"\\path'
    const line = JSON.stringify({ msg: `prefix ${secret} suffix` }) + '\n'

    expect(redactLogLine(line, [secret])).toBe('{"msg":"prefix [Redacted] suffix"}\n')
  })

  // 入れ子のオブジェクトと配列を対象にし，項目名や文字列以外の値を保つ．
  it(caseTitle(cases.nestedValues), () => {
    const line = JSON.stringify({
      secret: 'public',
      nested: { items: ['secret', { value: 'prefix secret suffix' }, 403, true, null] },
    })

    expect(JSON.parse(redactLogLine(line, ['secret']))).toEqual({
      secret: 'public',
      nested: { items: ['[Redacted]', { value: 'prefix [Redacted] suffix' }, 403, true, null] },
    })
  })

  // 同じ値が繰り返される場合も，異なる秘密値が混在する場合もすべて置換する．
  it(caseTitle(cases.multipleSecrets), () => {
    const line = JSON.stringify({ msg: 'first-secret second-secret first-secret' })
    const secrets = Object.freeze(['first-secret', 'second-secret'])

    expect(redactLogLine(line, secrets)).toBe('{"msg":"[Redacted] [Redacted] [Redacted]"}\n')
  })

  // 置換対象がなくても，秘密値一覧があるときは JSON 一件につき改行を一つ付ける．
  it(caseTitle(cases.lineEnding), () => {
    const line = '  {\n  "msg": "public"\n}\n\n'

    expect(redactLogLine(line, ['secret'])).toBe('{"msg":"public"}\n')
  })

  // 解析できないログを未加工で返さず，既存のログ関数が捕捉できるよう例外を伝える．
  it(caseTitle(cases.invalidJson), () => {
    expect(() => redactLogLine('{"msg":"secret"', ['secret'])).toThrow(SyntaxError)
  })
})
