import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const errorParamsSuite = {
  testFile: 'test/unit/errors/errorParams.test.ts',
  cases: {
    requiredParameters: {
      id: 'unit.error-params.requiredParameters',
      title: 'requires numeric HTTP status and timeout parameters',
      condition:
        'Constructor and failure argument types are checked with valid, missing, and incorrectly typed required parameters.',
      expectedResult:
        'HTTP errors require a numeric httpStatus and timeout errors require a numeric timeoutMs.',
    },
    httpConfigurationParameters: {
      id: 'unit.error-params.httpConfigurationParameters',
      title: 'requires one of the three HTTP configuration field names',
      condition:
        'CONFIG_INVALID_HTTP_CONFIG argument types use each supported fieldName or omit params, omit fieldName, or supply an invalid type or name.',
      expectedResult:
        'Both creation signatures require params with one of the three field names, and the options type preserves the required readonly fields.',
    },
    httpServerParameters: {
      id: 'unit.error-params.httpServerParameters',
      title: 'allows an optional HTTP server cause and rejects parameters',
      condition:
        'HTTP_SERVER_ERROR argument types omit options, supply a cause, or supply params including explicit undefined and null.',
      expectedResult:
        'Both creation signatures accept omitted options and arbitrary causes, while the options type and both signatures reject params.',
    },
    optionalParameters: {
      id: 'unit.error-params.optionalParameters',
      title: 'allows omitted response diagnostics and validates their supplied shape',
      condition:
        'Response validation error arguments omit params or provide valid and invalid detail arrays.',
      expectedResult:
        'Omitted params are accepted; supplied params require details containing string paths and messages.',
    },
    noParameters: {
      id: 'unit.error-params.noParameters',
      title: 'rejects parameters for classifications that only accept an optional cause',
      condition:
        'Classifications without parameters receive omitted options, arbitrary causes, or unexpected params.',
      expectedResult:
        'Omitted options and arbitrary causes are accepted, while params objects are rejected.',
    },
    classificationPairs: {
      id: 'unit.error-params.classificationPairs',
      title: 'keeps classification names paired with their own parameter types',
      condition:
        'Argument types combine mismatched classifications and params or an unresolved union of names with one parameter shape.',
      expectedResult:
        'Mismatched pairs and unresolved name unions are rejected by the constructor and failure signatures.',
    },
    optionsTypes: {
      id: 'unit.error-params.optionsTypes',
      title: 'shares classification-specific options across both creation signatures',
      condition:
        'AppErrorOptions for individual classifications and the public constructor and failure argument types are compared.',
      expectedResult:
        'Options preserve required and optional fields, and both creation signatures use AppErrorArgs.',
    },
  },
} as const satisfies CaseSuite
