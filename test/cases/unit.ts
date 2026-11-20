import type { CaseCatalog } from './types.ts'
import { caseCatalogSuite } from './unit/cases/catalog.ts'
import { caseCheckSuite } from './unit/cases/check.ts'
import { caseRenderSuite } from './unit/cases/render.ts'
import { configSuite } from './unit/config.ts'
import { appErrorSuite } from './unit/errors/appError.ts'
import { errorParamsSuite } from './unit/errors/errorParams.ts'
import { formatValidationIssuesSuite } from './unit/formatValidationIssues.ts'
import { createAppErrorClassSuite } from './unit/lib/errors/createAppErrorClass.ts'
import { genericResultSuite } from './unit/lib/genericResult.ts'
import { createLoggingSuite } from './unit/lib/logger/createLogging.ts'
import { redactLogLineSuite } from './unit/lib/logger/redactLogLine.ts'
import { summarizeCauseSuite } from './unit/lib/logger/summarizeCause.ts'
import { messageSuite } from './unit/lib/message.ts'
import { truncateTextSuite } from './unit/lib/text/truncateText.ts'
import { loggingConfigSuite } from './unit/logging/config.ts'
import { formatRecordSuite } from './unit/logging/formatRecord.ts'
import { loggerSuite } from './unit/logging/logger.ts'
import { normalizeVideoIdSuite } from './unit/normalizeVideoId.ts'
import { resultSuite } from './unit/result/result.ts'
import { createDuplicateErrorCheckSuite } from './unit/runtime/createDuplicateErrorCheck.ts'
import { processShutdownSuite } from './unit/runtime/processShutdown.ts'
import { mcpServerLifecycleSuite } from './unit/server/lifecycle.ts'
import { createVideosRequestSuite } from './unit/tools/getVideoInfo/createVideosRequest.ts'
import { handleGetVideoInfoSuite } from './unit/tools/getVideoInfo/handleGetVideoInfo.ts'
import { projectVideoInfoSuite } from './unit/tools/getVideoInfo/projectVideoInfo.ts'
import { resolveVideoOptionsSuite } from './unit/tools/getVideoInfo/resolveVideoOptions.ts'
import { inputSchemaSuite } from './unit/tools/getVideoInfo/schema/inputSchema.ts'
import { buildTranscriptPageSuite } from './unit/tools/getVideoTranscript/buildTranscriptPage.ts'
import { countTranscriptJsonCharactersSuite } from './unit/tools/getVideoTranscript/countTranscriptJsonCharacters.ts'
import { createFirstTranscriptPageSuite } from './unit/tools/getVideoTranscript/createFirstTranscriptPage.ts'
import { createTranscriptStoreSuite } from './unit/tools/getVideoTranscript/createTranscriptStore.ts'
import { readNextTranscriptPageSuite } from './unit/tools/getVideoTranscript/readNextTranscriptPage.ts'
import { sliceTranscriptTextSuite } from './unit/tools/getVideoTranscript/sliceTranscriptText.ts'
import { transcriptCursorCodecSuite } from './unit/tools/getVideoTranscript/transcriptCursorCodec.ts'
import { registerToolsSuite } from './unit/tools/registerTools.ts'
import { runToolSuite } from './unit/tools/runTool.ts'
import { mapYoutubeApiErrorSuite } from './unit/youtubeDataApi/mapYoutubeApiError.ts'
import { requestYoutubeApiSuite } from './unit/youtubeDataApi/requestYoutubeApi.ts'
import { requestYoutubeApiCancellationSuite } from './unit/youtubeDataApi/requestYoutubeApiCancellation.ts'
import { captionSchemaSuite } from './unit/youtubeDataApi/videos/captionSchema.ts'
import { createVideosListParamsSuite } from './unit/youtubeDataApi/videos/createVideosListParams.ts'
import { durationSchemaSuite } from './unit/youtubeDataApi/videos/durationSchema.ts'
import { fetchDefaultAudioLanguageSuite } from './unit/youtubeDataApi/videos/fetchDefaultAudioLanguage.ts'
import { fetchVideosSuite } from './unit/youtubeDataApi/videos/fetchVideos.ts'
import { parseVideosResponseSuite } from './unit/youtubeDataApi/videos/parseVideosResponse.ts'
import { statisticCountSchemaSuite } from './unit/youtubeDataApi/videos/statisticCountSchema.ts'
import { thumbnailsSchemaSuite } from './unit/youtubeDataApi/videos/thumbnailsSchema.ts'
import { assessSubtitleAvailabilitySuite } from './unit/ytDlp/assessSubtitleAvailability.ts'
import { checkBinaryChecksumSuite } from './unit/ytDlp/checkBinaryChecksum.ts'
import { classifyAutomaticCaptionUrlSuite } from './unit/ytDlp/classifyAutomaticCaptionUrl.ts'
import { collectSubtitleCandidatesSuite } from './unit/ytDlp/collectSubtitleCandidates.ts'
import { downloadVerifiedBinarySuite } from './unit/ytDlp/downloadVerifiedBinary.ts'
import { fetchSelectedWebVttSuite } from './unit/ytDlp/fetchSelectedWebVtt.ts'
import { fetchSubtitleInfoSuite } from './unit/ytDlp/fetchSubtitleInfo.ts'
import { fetchVideoSubtitlesSuite } from './unit/ytDlp/fetchVideoSubtitles.ts'
import { observeYtDlpProcessSuite } from './unit/ytDlp/observeYtDlpProcess.ts'
import { parseSubtitleInfoSuite } from './unit/ytDlp/parseSubtitleInfo.ts'
import { prepareBinarySuite } from './unit/ytDlp/prepareBinary.ts'
import { ytDlpReleaseSuite } from './unit/ytDlp/release.ts'
import { resolveBinaryPathSuite } from './unit/ytDlp/resolveBinaryPath.ts'
import { resolveCurrentYtDlpReleaseSuite } from './unit/ytDlp/resolveCurrentYtDlpRelease.ts'
import { runYtDlpSuite } from './unit/ytDlp/runYtDlp.ts'
import { selectSubtitleCandidateSuite } from './unit/ytDlp/selectSubtitleCandidate.ts'
import { selectYtDlpAssetSuite } from './unit/ytDlp/selectYtDlpAsset.ts'
import { signalRunningYtDlpGroupSuite } from './unit/ytDlp/signalRunningYtDlpGroup.ts'
import { startYtDlpProcessSuite } from './unit/ytDlp/startYtDlpProcess.ts'
import { terminateWindowsYtDlpTreeSuite } from './unit/ytDlp/terminateWindowsYtDlpTree.ts'
import { convertWebVttSuite } from './unit/ytDlp/transcript/convertWebVtt.ts'
import { formatWebVttCueTextSuite } from './unit/ytDlp/transcript/formatWebVttCueText.ts'
import { parseWebVttCuesSuite } from './unit/ytDlp/transcript/parseWebVttCues.ts'
import { parseWebVttTimestampSuite } from './unit/ytDlp/transcript/parseWebVttTimestamp.ts'

/** 単体テストの説明定義を，一覧の出力順に集約する． */
export const unitCases = {
  config: configSuite,
  message: messageSuite,
  truncateText: truncateTextSuite,
  summarizeCause: summarizeCauseSuite,
  redactLogLine: redactLogLineSuite,
  formatValidationIssues: formatValidationIssuesSuite,
  createAppErrorClass: createAppErrorClassSuite,
  genericResult: genericResultSuite,
  errorParams: errorParamsSuite,
  appError: appErrorSuite,
  result: resultSuite,
  mcpServerLifecycle: mcpServerLifecycleSuite,
  processShutdown: processShutdownSuite,
  createDuplicateErrorCheck: createDuplicateErrorCheckSuite,
  createLogging: createLoggingSuite,
  logger: loggerSuite,
  loggingConfig: loggingConfigSuite,
  formatRecord: formatRecordSuite,
  registerTools: registerToolsSuite,
  runTool: runToolSuite,
  handleGetVideoInfo: handleGetVideoInfoSuite,
  transcriptCursorCodec: transcriptCursorCodecSuite,
  buildTranscriptPage: buildTranscriptPageSuite,
  countTranscriptJsonCharacters: countTranscriptJsonCharactersSuite,
  createTranscriptStore: createTranscriptStoreSuite,
  createFirstTranscriptPage: createFirstTranscriptPageSuite,
  readNextTranscriptPage: readNextTranscriptPageSuite,
  sliceTranscriptText: sliceTranscriptTextSuite,
  durationSchema: durationSchemaSuite,
  createVideosListParams: createVideosListParamsSuite,
  requestYoutubeApi: requestYoutubeApiSuite,
  mapYoutubeApiError: mapYoutubeApiErrorSuite,
  normalizeVideoId: normalizeVideoIdSuite,
  inputSchema: inputSchemaSuite,
  resolveVideoOptions: resolveVideoOptionsSuite,
  createVideosRequest: createVideosRequestSuite,
  projectVideoInfo: projectVideoInfoSuite,
  parseVideosResponse: parseVideosResponseSuite,
  fetchVideos: fetchVideosSuite,
  fetchDefaultAudioLanguage: fetchDefaultAudioLanguageSuite,
  thumbnailsSchema: thumbnailsSchemaSuite,
  statisticCountSchema: statisticCountSchemaSuite,
  captionSchema: captionSchemaSuite,
  requestYoutubeApiCancellation: requestYoutubeApiCancellationSuite,
  ytDlpRelease: ytDlpReleaseSuite,
  resolveBinaryPath: resolveBinaryPathSuite,
  selectYtDlpAsset: selectYtDlpAssetSuite,
  resolveCurrentYtDlpRelease: resolveCurrentYtDlpReleaseSuite,
  checkBinaryChecksum: checkBinaryChecksumSuite,
  downloadVerifiedBinary: downloadVerifiedBinarySuite,
  prepareBinary: prepareBinarySuite,
  startYtDlpProcess: startYtDlpProcessSuite,
  observeYtDlpProcess: observeYtDlpProcessSuite,
  signalRunningYtDlpGroup: signalRunningYtDlpGroupSuite,
  terminateWindowsYtDlpTree: terminateWindowsYtDlpTreeSuite,
  runYtDlp: runYtDlpSuite,
  parseSubtitleInfo: parseSubtitleInfoSuite,
  fetchSubtitleInfo: fetchSubtitleInfoSuite,
  classifyAutomaticCaptionUrl: classifyAutomaticCaptionUrlSuite,
  collectSubtitleCandidates: collectSubtitleCandidatesSuite,
  assessSubtitleAvailability: assessSubtitleAvailabilitySuite,
  selectSubtitleCandidate: selectSubtitleCandidateSuite,
  fetchSelectedWebVtt: fetchSelectedWebVttSuite,
  fetchVideoSubtitles: fetchVideoSubtitlesSuite,
  parseWebVttTimestamp: parseWebVttTimestampSuite,
  parseWebVttCues: parseWebVttCuesSuite,
  formatWebVttCueText: formatWebVttCueTextSuite,
  convertWebVtt: convertWebVttSuite,
  caseCatalog: caseCatalogSuite,
  caseRender: caseRenderSuite,
  caseCheck: caseCheckSuite,
} as const satisfies CaseCatalog
