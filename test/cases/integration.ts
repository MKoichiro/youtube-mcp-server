import { completeChannelLoginSuite } from './integration/auth/completeChannelLogin.ts'
import { exchangeGoogleLoginCodeSuite } from './integration/auth/exchangeGoogleLoginCode.ts'
import { fetchLoginChannelSuite } from './integration/auth/fetchLoginChannel.ts'
import { handleLoginCallbackRequestSuite } from './integration/auth/handleLoginCallbackRequest.ts'
import { resolveLoginRefreshTokenSuite } from './integration/auth/resolveLoginRefreshToken.ts'
import { runChannelLoginSuite } from './integration/auth/runChannelLogin.ts'
import { runChannelLogoutSuite } from './integration/auth/runChannelLogout.ts'
import { runChannelSelectionSuite } from './integration/auth/runChannelSelection.ts'
import { startLoginCallbackListenerSuite } from './integration/auth/startLoginCallbackListener.ts'
import { wslAuthStoreLockSuite } from './integration/auth/wsl/acquireWslAuthStoreWriteLock.ts'
import { wslSecretServiceWriteSuite } from './integration/auth/wsl/createWslAuthStoreWriter.ts'
import { wslSecretServiceSuite } from './integration/auth/wsl/readWslAuthStoreRecord.ts'
import { wslAuthStoreSuite } from './integration/auth/wsl/wslAuthStore.ts'
import { caseCheckSuite } from './integration/cases/check.ts'
import { runAuthCommandSuite } from './integration/cli/runAuthCommand.ts'
import { eslintSuite } from './integration/config/eslint.ts'
import { loggingSuite } from './integration/logging/logger.ts'
import { runHttpServerSuite } from './integration/runtime/runHttpServer.ts'
import { createMcpServerSuite } from './integration/server/createMcpServer.ts'
import { getVideoInfoCancellationSuite } from './integration/tools/getVideoInfo/getVideoInfoCancellation.ts'
import { handleGetVideoInfoSuite } from './integration/tools/getVideoInfo/handleGetVideoInfo.ts'
import { registerGetVideoInfoSuite } from './integration/tools/getVideoInfo/registerGetVideoInfo.ts'
import { registerGetVideoTranscriptSuite } from './integration/tools/getVideoTranscript/registerGetVideoTranscript.ts'
import { transcriptPaginationSuite } from './integration/tools/getVideoTranscript/transcriptPagination.ts'
import { httpTransportSuite } from './integration/transport/http.ts'
import { youtubeClientSuite } from './integration/youtubeDataApi/youtubeClient.ts'
import type { CaseCatalog } from './types.ts'

/** 結合テストの説明定義を，一覧の出力順に集約する． */
export const integrationCases = {
  completeChannelLogin: completeChannelLoginSuite,
  exchangeGoogleLoginCode: exchangeGoogleLoginCodeSuite,
  fetchLoginChannel: fetchLoginChannelSuite,
  handleLoginCallbackRequest: handleLoginCallbackRequestSuite,
  resolveLoginRefreshToken: resolveLoginRefreshTokenSuite,
  runChannelLogin: runChannelLoginSuite,
  runChannelLogout: runChannelLogoutSuite,
  runChannelSelection: runChannelSelectionSuite,
  startLoginCallbackListener: startLoginCallbackListenerSuite,
  wslAuthStore: wslAuthStoreSuite,
  wslAuthStoreLock: wslAuthStoreLockSuite,
  wslSecretService: wslSecretServiceSuite,
  wslSecretServiceWrite: wslSecretServiceWriteSuite,
  getVideoInfoCancellation: getVideoInfoCancellationSuite,
  caseCheck: caseCheckSuite,
  runAuthCommand: runAuthCommandSuite,
  eslint: eslintSuite,
  logging: loggingSuite,
  createMcpServer: createMcpServerSuite,
  runHttpServer: runHttpServerSuite,
  handleGetVideoInfo: handleGetVideoInfoSuite,
  registerGetVideoInfo: registerGetVideoInfoSuite,
  registerGetVideoTranscript: registerGetVideoTranscriptSuite,
  transcriptPagination: transcriptPaginationSuite,
  httpTransport: httpTransportSuite,
  youtubeClient: youtubeClientSuite,
} as const satisfies CaseCatalog
