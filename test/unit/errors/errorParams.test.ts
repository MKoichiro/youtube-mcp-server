import { describe, expectTypeOf, it } from 'vitest'

import type { AppError, AppErrorArgs, AppErrorOptions, ErrorName } from '#src/errors/index'
import type { failure } from '#src/result/index'
import { caseTitle } from '#test/cases/helpers'
import { errorParamsSuite } from '#test/cases/unit/errors/errorParams'

const cases = errorParamsSuite.cases

type ConstructorArgs = ConstructorParameters<typeof AppError>
type FailureArgs = Parameters<typeof failure>

// expectTypeOf の検証は npm run typecheck が行う．
// Vitest だけでは型の正誤を判定しないため，npm run check で両方を確認する．
describe('Application error parameter types', () => {
  it(caseTitle(cases.requiredParameters), () => {
    type ValidArgs =
      | ['YOUTUBE_HTTP_ERROR', { params: { httpStatus: number } }]
      | ['YOUTUBE_TIMEOUT', { params: { timeoutMs: number }; cause: unknown }]

    type InvalidArgs =
      | ['YOUTUBE_HTTP_ERROR']
      | ['YOUTUBE_HTTP_ERROR', undefined]
      | ['YOUTUBE_HTTP_ERROR', { cause: unknown }]
      | ['YOUTUBE_HTTP_ERROR', { params: { status: number } }]
      | ['YOUTUBE_HTTP_ERROR', { params: { httpStatus: string } }]
      | ['YOUTUBE_TIMEOUT']
      | ['YOUTUBE_TIMEOUT', { params: Record<string, never> }]
      | ['YOUTUBE_TIMEOUT', { params: { timeoutMs: string } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()

    // invalid のいずれか一つでも受理されると，Extract の結果が never ではなくなる．
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.httpConfigurationParameters), () => {
    type ValidArgs =
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: 'HTTP_PORT' } }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: 'HTTP_ALLOWED_HOSTS' } }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: 'HTTP_ALLOWED_ORIGINS' } }]

    type InvalidArgs =
      | ['CONFIG_INVALID_HTTP_CONFIG']
      | ['CONFIG_INVALID_HTTP_CONFIG', undefined]
      | ['CONFIG_INVALID_HTTP_CONFIG', { cause: unknown }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: undefined }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: null }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: string }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: Record<string, never> }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: undefined } }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: null } }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: number } }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: string } }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: 'YOUTUBE_API_KEY' } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
    expectTypeOf<AppErrorOptions<'CONFIG_INVALID_HTTP_CONFIG'>>().toEqualTypeOf<
      { readonly cause?: unknown } & {
        readonly params: {
          readonly fieldName: 'HTTP_PORT' | 'HTTP_ALLOWED_HOSTS' | 'HTTP_ALLOWED_ORIGINS'
        }
      }
    >()
  })

  it(caseTitle(cases.httpServerParameters), () => {
    type ValidArgs =
      | ['HTTP_SERVER_ERROR']
      | ['HTTP_SERVER_ERROR', undefined]
      | ['HTTP_SERVER_ERROR', Record<string, never>]
      | ['HTTP_SERVER_ERROR', { cause: unknown }]
      | ['HTTP_SERVER_ERROR', { cause: undefined }]

    type InvalidArgs =
      | ['HTTP_SERVER_ERROR', { params: Record<string, never> }]
      | ['HTTP_SERVER_ERROR', { params: undefined }]
      | ['HTTP_SERVER_ERROR', { params: null }]
      | ['HTTP_SERVER_ERROR', { params: { fieldName: 'HTTP_PORT' } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
    expectTypeOf<AppErrorOptions<'HTTP_SERVER_ERROR'>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
  })

  it(caseTitle(cases.transcriptSelectionParameters), () => {
    type SubtitleType = 'manual' | 'automatic'
    type ValidArgs =
      | ['TRANSCRIPT_STREAM_UNAVAILABLE', { params: { state: 'live' | 'upcoming' } }]
      | ['TRANSCRIPT_LIST_MISSING', { params: { subtitleType: SubtitleType } }]
      | ['TRANSCRIPT_CANDIDATES_UNRESOLVED', { params: { subtitleType: SubtitleType } }]

    type InvalidArgs =
      | ['TRANSCRIPT_STREAM_UNAVAILABLE']
      | ['TRANSCRIPT_STREAM_UNAVAILABLE', { params: { state: 'post_live' } }]
      | ['TRANSCRIPT_LIST_MISSING', { params: { subtitleType: 'translated' } }]
      | ['TRANSCRIPT_CANDIDATES_UNRESOLVED', { params: { subtitleType: string } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.transcriptLimitParameters), () => {
    type OutputLimit = {
      readonly stage: 'list' | 'download'
      readonly stream: 'stdout' | 'stderr'
      readonly limitBytes: number
    }
    expectTypeOf<AppErrorOptions<'TRANSCRIPT_PROCESS_OUTPUT_TOO_LARGE'>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params: OutputLimit }
    >()

    type ValidArgs =
      | ['TRANSCRIPT_WEBVTT_TOO_LARGE', { params: { limitBytes: number } }]
      | ['TRANSCRIPT_STORE_LIMIT_EXCEEDED', { params: { limitBytes: number } }]
      | ['TRANSCRIPT_PAGE_TOO_LARGE', { params: { limitCharacters: number } }]
      | ['TRANSCRIPT_TIMEOUT', { params: { timeoutMs: number } }]

    type InvalidArgs =
      | ['TRANSCRIPT_WEBVTT_TOO_LARGE', { params: { limitCharacters: number } }]
      | ['TRANSCRIPT_STORE_LIMIT_EXCEEDED', { params: { limitBytes: string } }]
      | ['TRANSCRIPT_PAGE_TOO_LARGE', { params: { limitBytes: number } }]
      | ['TRANSCRIPT_TIMEOUT', { cause: unknown }]
      | ['TRANSCRIPT_TIMEOUT', { params: { timeoutMs: string } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.transcriptNoParameters), () => {
    type Name =
      | 'INPUT_INVALID_TRANSCRIPT_CURSOR'
      | 'TRANSCRIPT_PREPARATION_FAILED'
      | 'TRANSCRIPT_LIST_FAILED'
      | 'TRANSCRIPT_LIST_INVALID'
      | 'TRANSCRIPT_LIVE_STATUS_UNKNOWN'
      | 'TRANSCRIPT_ARCHIVE_PROCESSING'
      | 'TRANSCRIPT_NO_SUBTITLES'
      | 'TRANSCRIPT_WEBVTT_UNAVAILABLE'
      | 'TRANSCRIPT_DOWNLOAD_FAILED'
      | 'TRANSCRIPT_WEBVTT_INVALID'
      | 'TRANSCRIPT_RESULT_UNAVAILABLE'

    expectTypeOf<AppErrorOptions<Name>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
  })

  it(caseTitle(cases.optionalParameters), () => {
    type ValidArgs =
      | ['YOUTUBE_RESPONSE_INVALID']
      | ['YOUTUBE_RESPONSE_INVALID', undefined]
      | ['YOUTUBE_RESPONSE_INVALID', Record<string, never>]
      | ['YOUTUBE_RESPONSE_INVALID', { cause: unknown }]
      | [
          'YOUTUBE_RESPONSE_INVALID',
          {
            params: {
              readonly details: readonly {
                readonly path: string
                readonly message: string
              }[]
            }
          },
        ]

    type InvalidArgs =
      | ['YOUTUBE_RESPONSE_INVALID', { params: undefined }]
      | ['YOUTUBE_RESPONSE_INVALID', { params: null }]
      | ['YOUTUBE_RESPONSE_INVALID', { params: Record<string, never> }]
      | ['YOUTUBE_RESPONSE_INVALID', { params: { details: string } }]
      | ['YOUTUBE_RESPONSE_INVALID', { params: { details: { message: string }[] } }]
      | ['YOUTUBE_RESPONSE_INVALID', { params: { details: { path: string }[] } }]
      | ['YOUTUBE_RESPONSE_INVALID', { params: { details: { path: number; message: string }[] } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.noParameters), () => {
    type ValidArgs =
      | ['INPUT_INVALID_VIDEO']
      | ['INPUT_INVALID_VIDEO', undefined]
      | ['YOUTUBE_NETWORK_ERROR', { cause: unknown }]
      | ['UNEXPECTED_ERROR', { cause: undefined }]

    type InvalidArgs =
      | ['INPUT_INVALID_VIDEO', { params: Record<string, never> }]
      | ['INPUT_INVALID_VIDEO', { params: undefined }]
      | ['YOUTUBE_NETWORK_ERROR', { params: { httpStatus: number } }]
      | ['UNEXPECTED_ERROR', { params: { details: string } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.classificationPairs), () => {
    type InvalidArgs =
      | ['UNKNOWN_ERROR']
      | ['YOUTUBE_HTTP_ERROR', { params: { timeoutMs: number } }]
      | ['YOUTUBE_TIMEOUT', { params: { httpStatus: number } }]
      | ['YOUTUBE_HTTP_ERROR' | 'YOUTUBE_TIMEOUT', { params: { httpStatus: number } }]
      | ['YOUTUBE_HTTP_ERROR' | 'YOUTUBE_RESPONSE_INVALID']
      | [ErrorName]

    // 分類名がまだ絞られていない変数にも，別分類の補足値を組み合わせられない．
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.optionsTypes), () => {
    expectTypeOf<ConstructorArgs>().toEqualTypeOf<AppErrorArgs>()
    expectTypeOf<FailureArgs>().toEqualTypeOf<AppErrorArgs>()

    expectTypeOf<AppErrorOptions<'YOUTUBE_HTTP_ERROR'>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params: { readonly httpStatus: number } }
    >()
    expectTypeOf<AppErrorOptions<'YOUTUBE_RESPONSE_INVALID'>>().toEqualTypeOf<
      { readonly cause?: unknown } & {
        readonly params?: {
          readonly details: readonly { readonly path: string; readonly message: string }[]
        }
      }
    >()
    expectTypeOf<AppErrorOptions<'INPUT_INVALID_VIDEO'>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
  })
})
