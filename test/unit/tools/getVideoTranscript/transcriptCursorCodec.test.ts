import { describe, expect, it } from 'vitest'
import { ZodError } from 'zod'

import type { TranscriptCursorPayload } from '#src/tools/getVideoTranscript/transcriptCursor'
import {
  decodeTranscriptCursor,
  encodeTranscriptCursor,
  MAX_TRANSCRIPT_CURSOR_LENGTH,
} from '#src/tools/getVideoTranscript/transcriptCursorCodec'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { transcriptCursorCodecSuite } from '#test/cases/unit/tools/getVideoTranscript/transcriptCursorCodec'

const cases = transcriptCursorCodecSuite.cases
const transcriptId = '12345678-1234-4234-8234-123456789abc'
const zeroPayload: TranscriptCursorPayload = {
  version: 1,
  transcriptId,
  position: { segmentIndex: 0, textOffset: 0 },
}

// Build the expected cursor from fixed JSON independently of the production encoder.
const zeroJson =
  '{"version":1,"transcriptId":"12345678-1234-4234-8234-123456789abc",' +
  '"position":{"segmentIndex":0,"textOffset":0}}'
/**
 * Encodes arbitrary data using the cursor's wire encoding.
 *
 * @param data - Bytes or text to encode.
 * @returns The base64url representation without padding.
 */
const base64url = (data: string | Buffer): string => Buffer.from(data).toString('base64url')
const zeroCursor = base64url(zeroJson)

/**
 * Deliberately cross static type boundaries to exercise runtime validation of external and internal
 * input.
 *
 * @param payload - Untyped candidate for the runtime cursor checks.
 * @returns An encoded cursor if the candidate is valid.
 * @throws A ZodError if validation fails.
 */
const encodeUnknown = (payload: unknown): string =>
  encodeTranscriptCursor(payload as TranscriptCursorPayload)

/**
 * Checks invalid payload handling during encoding and decoding.
 *
 * @param payload - Malformed payload to encode and serialize.
 * @returns No value.
 * @throws Fails if encoding accepts the payload or decoding produces a value.
 */
const expectInvalidPayload = (payload: unknown): void => {
  expect(() => encodeUnknown(payload)).toThrow(ZodError)
  expect(decodeTranscriptCursor(base64url(JSON.stringify(payload)))).toBeNull()
}

describe('transcriptCursorCodec', () => {
  it.each(
    caseRows(cases.accepted, {
      ordinary: {
        payload: { ...zeroPayload, position: { segmentIndex: 12, textOffset: 34 } },
        json:
          '{"version":1,"transcriptId":"12345678-1234-4234-8234-123456789abc",' +
          '"position":{"segmentIndex":12,"textOffset":34}}',
      },
      zero: { payload: zeroPayload, json: zeroJson },
      maximum: {
        payload: {
          ...zeroPayload,
          position: {
            segmentIndex: Number.MAX_SAFE_INTEGER,
            textOffset: Number.MAX_SAFE_INTEGER,
          },
        },
        json:
          '{"version":1,"transcriptId":"12345678-1234-4234-8234-123456789abc",' +
          '"position":{"segmentIndex":9007199254740991,"textOffset":9007199254740991}}',
      },
      uppercase: {
        payload: { ...zeroPayload, transcriptId: '12345678-1234-4234-8234-123456789ABC' },
        json:
          '{"version":1,"transcriptId":"12345678-1234-4234-8234-123456789ABC",' +
          '"position":{"segmentIndex":0,"textOffset":0}}',
      },
      mixedCase: {
        payload: { ...zeroPayload, transcriptId: '12345678-1234-4234-8234-123456789AbC' },
        json:
          '{"version":1,"transcriptId":"12345678-1234-4234-8234-123456789AbC",' +
          '"position":{"segmentIndex":0,"textOffset":0}}',
      },
    }),
  )('$name', ({ data }) => {
    const expected = base64url(data.json)
    expect(encodeTranscriptCursor(data.payload)).toBe(expected)
    expect(decodeTranscriptCursor(expected)).toStrictEqual(data.payload)
    expect(MAX_TRANSCRIPT_CURSOR_LENGTH).toBe(256)
    expect(expected.length).toBeLessThanOrEqual(MAX_TRANSCRIPT_CURSOR_LENGTH)
    expect(expected).toMatch(/^[A-Za-z0-9_-]+$/)
  })

  it(caseTitle(cases.orderedFrozen), () => {
    const position = Object.freeze({ textOffset: 0, segmentIndex: 0 })
    const payload = Object.freeze({ position, transcriptId, version: 1 as const })

    expect(encodeTranscriptCursor(payload)).toBe(zeroCursor)
    expect(payload).toStrictEqual(zeroPayload)
    expect(Object.keys(payload)).toEqual(['position', 'transcriptId', 'version'])
    expect(Object.keys(position)).toEqual(['textOffset', 'segmentIndex'])
  })

  it(caseTitle(cases.negativeZero), () => {
    const cursor = encodeTranscriptCursor({
      ...zeroPayload,
      position: { segmentIndex: -0, textOffset: -0 },
    })

    expect(cursor).toBe(zeroCursor)
    expect(decodeTranscriptCursor(cursor)).toStrictEqual(zeroPayload)
  })

  it.each(
    caseRows(cases.invalidShape, {
      nullRoot: null,
      arrayRoot: [],
      stringRoot: 'cursor',
      numberRoot: 1,
      unknownRoot: { ...zeroPayload, extra: true },
      missingVersion: { transcriptId, position: zeroPayload.position },
      missingId: { version: 1, position: zeroPayload.position },
      missingPosition: { version: 1, transcriptId },
      nullPosition: { ...zeroPayload, position: null },
      arrayPosition: { ...zeroPayload, position: [] },
      stringPosition: { ...zeroPayload, position: '0' },
      unknownPosition: { ...zeroPayload, position: { ...zeroPayload.position, extra: true } },
      missingSegment: { ...zeroPayload, position: { textOffset: 0 } },
      missingOffset: { ...zeroPayload, position: { segmentIndex: 0 } },
    }),
  )('$name', ({ data }) => {
    expectInvalidPayload(data)
  })

  it.each(caseRows(cases.invalidVersion, { unsupported: 2, string: '1', null: null }))(
    '$name',
    ({ data }) => {
      expectInvalidPayload({ ...zeroPayload, version: data })
    },
  )

  it.each(
    caseRows(cases.invalidId, {
      null: null,
      number: 1,
      empty: '',
      short: '12345678-1234-4234-8234-123456789ab',
      otherVersion: '12345678-1234-1234-8234-123456789abc',
      variant: '12345678-1234-4234-7234-123456789abc',
      nil: '00000000-0000-0000-0000-000000000000',
      whitespace: ` ${transcriptId} `,
    }),
  )('$name', ({ data }) => {
    expectInvalidPayload({ ...zeroPayload, transcriptId: data })
  })

  it.each(
    caseRows(cases.invalidPosition, {
      negativeSegment: { segmentIndex: -1, textOffset: 0 },
      fractionalSegment: { segmentIndex: 0.5, textOffset: 0 },
      stringSegment: { segmentIndex: '0', textOffset: 0 },
      nullSegment: { segmentIndex: null, textOffset: 0 },
      booleanSegment: { segmentIndex: false, textOffset: 0 },
      unsafeSegment: { segmentIndex: Number.MAX_SAFE_INTEGER + 1, textOffset: 0 },
      negativeOffset: { segmentIndex: 0, textOffset: -1 },
      fractionalOffset: { segmentIndex: 0, textOffset: 0.5 },
      stringOffset: { segmentIndex: 0, textOffset: '0' },
      nullOffset: { segmentIndex: 0, textOffset: null },
      booleanOffset: { segmentIndex: 0, textOffset: false },
      unsafeOffset: { segmentIndex: 0, textOffset: Number.MAX_SAFE_INTEGER + 1 },
    }),
  )('$name', ({ data }) => {
    expectInvalidPayload({ ...zeroPayload, position: data })
  })

  it.each(
    caseRows(cases.internalValues, {
      undefinedRoot: undefined,
      undefinedVersion: { ...zeroPayload, version: undefined },
      undefinedId: { ...zeroPayload, transcriptId: undefined },
      undefinedPosition: { ...zeroPayload, position: undefined },
      undefinedSegment: { ...zeroPayload, position: { segmentIndex: undefined, textOffset: 0 } },
      undefinedOffset: { ...zeroPayload, position: { segmentIndex: 0, textOffset: undefined } },
      nan: { ...zeroPayload, position: { segmentIndex: Number.NaN, textOffset: 0 } },
      infinity: { ...zeroPayload, position: { segmentIndex: 0, textOffset: Infinity } },
      negativeInfinity: { ...zeroPayload, position: { segmentIndex: -Infinity, textOffset: 0 } },
      bigint: { ...zeroPayload, position: { segmentIndex: 0, textOffset: 0n } },
    }),
  )('$name', ({ data }) => {
    expect(() => encodeUnknown(data)).toThrow(ZodError)
  })

  it.each(
    caseRows(cases.invalidText, {
      empty: '',
      padding: zeroCursor + '==',
      space: ' ' + zeroCursor,
      newline: zeroCursor + '\n',
      standardAlphabet: '+' + zeroCursor.slice(1),
      nonAscii: '字' + zeroCursor,
      impossibleLength: 'A',
      atLimit: 'A'.repeat(256),
      aboveLimit: 'A'.repeat(257),
      // Replacing the final Q with R decodes to identical bytes but leaves nonzero unused bits.
      unusedBits: zeroCursor.slice(0, -1) + 'R',
    }),
  )('$name', ({ data }) => {
    expect(decodeTranscriptCursor(data)).toBeNull()
  })

  it.each(
    caseRows(cases.invalidJson, {
      empty: '',
      incomplete: zeroJson.slice(0, -1),
      trailingComma: zeroJson.slice(0, -1) + ',}',
      twoDocuments: zeroJson + '{}',
      undefined: 'undefined',
      controlCharacter: zeroJson.replace(transcriptId, transcriptId + '\n'),
      infiniteNumber: zeroJson.replace('"textOffset":0', '"textOffset":1e309'),
    }),
  )('$name', ({ data }) => {
    expect(decodeTranscriptCursor(base64url(data))).toBeNull()
  })

  it.each(
    caseRows(cases.nonCanonicalJson, {
      whitespace: ' ' + zeroJson + '\n',
      rootOrder:
        '{"transcriptId":"12345678-1234-4234-8234-123456789abc",' +
        '"version":1,"position":{"segmentIndex":0,"textOffset":0}}',
      positionOrder: zeroJson.replace(
        '"segmentIndex":0,"textOffset":0',
        '"textOffset":0,"segmentIndex":0',
      ),
      duplicateRoot: zeroJson.replace('"version":1', '"version":2,"version":1'),
      duplicatePosition: zeroJson.replace('"textOffset":0', '"textOffset":-1,"textOffset":0'),
      // cspell:disable-next-line
      escapedKey: zeroJson.replace('"version"', '"\\u0076ersion"'),
      escapedId: zeroJson.replace('"12345678-', '"\\u00312345678-'),
      negativeZero: zeroJson.replace('"textOffset":0', '"textOffset":-0'),
      decimal: zeroJson.replace('"textOffset":0', '"textOffset":0.0'),
      exponent: zeroJson.replace('"textOffset":0', '"textOffset":0e0'),
      roundedFraction: zeroJson.replace('"textOffset":0', '"textOffset":1.00000000000000001'),
      versionDecimal: zeroJson.replace('"version":1', '"version":1.0'),
      byteOrderMark: '\uFEFF' + zeroJson,
    }),
  )('$name', ({ data }) => {
    expect(decodeTranscriptCursor(base64url(data))).toBeNull()
  })

  it(caseTitle(cases.invalidUtf8), () => {
    const bytes = Buffer.concat([
      Buffer.from('{"transcriptId":"'),
      Buffer.from([0xff]),
      Buffer.from('",' + zeroJson.slice(1)),
    ])

    expect(decodeTranscriptCursor(base64url(bytes))).toBeNull()
  })
})
