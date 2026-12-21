import type { CaseCatalog } from './types.ts'
import { confirmActiveChannelSuite } from './unit/auth/channelAccess/confirmActiveChannel.ts'
import { createActiveChannelClientProviderSuite } from './unit/auth/channelAccess/createActiveChannelClientProvider.ts'
import { readActiveChannelAuthorizationSuite } from './unit/auth/channelAccess/readActiveChannelAuthorization.ts'
import { readConnectedChannelsSuite } from './unit/auth/channelAccess/readConnectedChannels.ts'
import { buildChannelChoicesSuite } from './unit/auth/channelSelection/buildChannelChoices.ts'
import { requireSelectableChannelStateSuite } from './unit/auth/channelSelection/requireSelectableChannelState.ts'
import { saveActiveChannelSuite } from './unit/auth/channelSelection/saveActiveChannel.ts'
import { desktopClientConfigSuite } from './unit/auth/clientConfig/desktopClientConfig.ts'
import { readDesktopClientFileSuite } from './unit/auth/clientConfig/readDesktopClientFile.ts'
import { parseLoginCallbackSuite } from './unit/auth/login/callback/parseLoginCallback.ts'
import { createGoogleLoginRequestSuite } from './unit/auth/login/createGoogleLoginRequest.ts'
import { parseLoginChannelSuite } from './unit/auth/login/parseLoginChannel.ts'
import { resolveLoginClientConfigSuite } from './unit/auth/login/resolveLoginClientConfig.ts'
import { saveLoginChannelSuite } from './unit/auth/login/saveLoginChannel.ts'
import { beginChannelRevocationSuite } from './unit/auth/logout/beginChannelRevocation.ts'
import { revokeGoogleRefreshTokenSuite } from './unit/auth/logout/revokeGoogleRefreshToken.ts'
import { saveRevocationProgressSuite } from './unit/auth/logout/saveRevocationProgress.ts'
import { parseGoogleTokenResponseSuite } from './unit/auth/parseGoogleTokenResponse.ts'
import { resolveGoogleTokenAccessSuite } from './unit/auth/resolveGoogleTokenAccess.ts'
import { authStoreSuite } from './unit/auth/store/authStore.ts'
import { authStoreStateSuite } from './unit/auth/store/authStoreState.ts'
import { authStoreStateCodecSuite } from './unit/auth/store/authStoreStateCodec.ts'
import { readAuthStoreStateSuite } from './unit/auth/store/readAuthStoreState.ts'
import { resolveAuthStoreSuite } from './unit/auth/store/resolveAuthStore.ts'
import { updateAuthStoreStateSuite } from './unit/auth/store/updateAuthStoreState.ts'
import { acquireWindowsAuthStoreWriteLockSuite } from './unit/auth/store/windows/acquireWindowsAuthStoreWriteLock.ts'
import { createWindowsAuthStoreSuite } from './unit/auth/store/windows/createWindowsAuthStore.ts'
import { createWindowsAuthStoreReaderSuite } from './unit/auth/store/windows/createWindowsAuthStoreReader.ts'
import { createWindowsAuthStoreWriterSuite } from './unit/auth/store/windows/createWindowsAuthStoreWriter.ts'
import { windowsAuthStoreProtectionSuite } from './unit/auth/store/windows/windowsAuthStoreProtection.ts'
import { acquireWslAuthStoreWriteLockSuite } from './unit/auth/store/wsl/acquireWslAuthStoreWriteLock.ts'
import { createWslAuthStoreReaderSuite } from './unit/auth/store/wsl/createWslAuthStoreReader.ts'
import { createWslAuthStoreWriterSuite } from './unit/auth/store/wsl/createWslAuthStoreWriter.ts'
import { findWslAuthStoreItemSuite } from './unit/auth/store/wsl/findWslAuthStoreItem.ts'
import { readWslAuthStoreRecordSuite } from './unit/auth/store/wsl/readWslAuthStoreRecord.ts'
import { resolveWslAuthStoreCollectionSuite } from './unit/auth/store/wsl/resolveWslAuthStoreCollection.ts'
import { wslAuthStoreSuite } from './unit/auth/store/wsl/wslAuthStore.ts'
import { youtubeAccessSuite } from './unit/auth/youtubeAccess.ts'
import { caseCatalogSuite } from './unit/cases/catalog.ts'
import { caseCheckSuite } from './unit/cases/check.ts'
import { caseRenderSuite } from './unit/cases/render.ts'
import { authTerminalSuite } from './unit/cli/authTerminal.ts'
import { parseCliArgsSuite } from './unit/cli/parseCliArgs.ts'
import { runAuthCliSuite } from './unit/cli/runAuthCli.ts'
import { configSuite } from './unit/config.ts'
import { appErrorSuite } from './unit/errors/appError.ts'
import { errorParamsSuite } from './unit/errors/errorParams.ts'
import { formatValidationIssuesSuite } from './unit/formatValidationIssues.ts'
import { buildAnalysisRequestSuite } from './unit/gemini/buildAnalysisRequest.ts'
import { classifyGeminiErrorSuite } from './unit/gemini/classifyGeminiError.ts'
import { createGeminiVideoAnalyzerSuite } from './unit/gemini/createGeminiVideoAnalyzer.ts'
import { parseAnalysisResponseSuite } from './unit/gemini/parseAnalysisResponse.ts'
import { readAnalysisUsageSuite } from './unit/gemini/readAnalysisUsage.ts'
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
import { normalizeChannelReferenceSuite } from './unit/normalizeChannelReference.ts'
import { normalizePlaylistIdSuite } from './unit/normalizePlaylistId.ts'
import { normalizeVideoIdSuite } from './unit/normalizeVideoId.ts'
import { resultSuite } from './unit/result/result.ts'
import { createDuplicateErrorCheckSuite } from './unit/runtime/createDuplicateErrorCheck.ts'
import { processShutdownSuite } from './unit/runtime/processShutdown.ts'
import { runApplicationSuite } from './unit/runtime/runApplication.ts'
import { mcpServerLifecycleSuite } from './unit/server/lifecycle.ts'
import { handleAddVideosToPlaylistSuite } from './unit/tools/addVideosToPlaylist/handleAddVideosToPlaylist.ts'
import { addVideosToPlaylistInputSchemaSuite } from './unit/tools/addVideosToPlaylist/schema/inputSchema.ts'
import { addVideosToPlaylistOutputSchemaSuite } from './unit/tools/addVideosToPlaylist/schema/structuredContentSchema.ts'
import { analysisLimitsSuite } from './unit/tools/analyzeVideo/analysisLimits.ts'
import { handleAnalyzeVideoSuite } from './unit/tools/analyzeVideo/handleAnalyzeVideo.ts'
import { resolveAnalysisRangeSuite } from './unit/tools/analyzeVideo/resolveAnalysisRange.ts'
import { analyzeVideoInputSchemaSuite } from './unit/tools/analyzeVideo/schema/inputSchema.ts'
import { analyzeVideoOutputSchemaSuite } from './unit/tools/analyzeVideo/schema/structuredContentSchema.ts'
import { prepareChannelInputsSuite } from './unit/tools/channelBatch/prepareChannelInputs.ts'
import { projectChannelInfoSuite } from './unit/tools/channelInfo/projectChannelInfo.ts'
import { handleCheckMySubscriptionsSuite } from './unit/tools/checkMySubscriptions/handleCheckMySubscriptions.ts'
import { lookupSubscriptionsSuite } from './unit/tools/checkMySubscriptions/lookupSubscriptions.ts'
import { commentCursorCodecSuite } from './unit/tools/commentPagination/commentCursorCodec.ts'
import { resolveCommentPageRequestSuite } from './unit/tools/commentPagination/resolveCommentPageRequest.ts'
import { commentWriteInputSchemasSuite } from './unit/tools/commentWrite/inputSchemas.ts'
import { normalizeCommentWriteSuite } from './unit/tools/commentWrite/normalizeCommentWrite.ts'
import { commentWriteOutputSchemasSuite } from './unit/tools/commentWrite/outputSchemas.ts'
import { handleCreatePlaylistSuite } from './unit/tools/createPlaylist/handleCreatePlaylist.ts'
import { createPlaylistInputSchemaSuite } from './unit/tools/createPlaylist/schema/inputSchema.ts'
import { createPlaylistOutputSchemaSuite } from './unit/tools/createPlaylist/schema/structuredContentSchema.ts'
import { createPlaylistItemIdSchemaSuite } from './unit/tools/createPlaylistItemIdSchema.ts'
import { createToolDependenciesSuite } from './unit/tools/createToolDependencies.ts'
import { handleDeletePlaylistSuite } from './unit/tools/deletePlaylist/handleDeletePlaylist.ts'
import { deletePlaylistInputSchemaSuite } from './unit/tools/deletePlaylist/schema/inputSchema.ts'
import { deletePlaylistOutputSchemaSuite } from './unit/tools/deletePlaylist/schema/structuredContentSchema.ts'
import { handleGetChannelInfoSuite } from './unit/tools/getChannelInfo/handleGetChannelInfo.ts'
import { handleGetMyChannelInfoSuite } from './unit/tools/getMyChannelInfo/handleGetMyChannelInfo.ts'
import { getToolRequestSignalSuite } from './unit/tools/getToolRequestSignal.ts'
import { createVideosRequestSuite } from './unit/tools/getVideoInfo/createVideosRequest.ts'
import { handleGetVideoInfoSuite } from './unit/tools/getVideoInfo/handleGetVideoInfo.ts'
import { projectVideoInfoSuite } from './unit/tools/getVideoInfo/projectVideoInfo.ts'
import { resolveVideoOptionsSuite } from './unit/tools/getVideoInfo/resolveVideoOptions.ts'
import { inputSchemaSuite } from './unit/tools/getVideoInfo/schema/inputSchema.ts'
import { buildTranscriptPageSuite } from './unit/tools/getVideoTranscript/buildTranscriptPage.ts'
import { countTranscriptJsonCharactersSuite } from './unit/tools/getVideoTranscript/countTranscriptJsonCharacters.ts'
import { createFirstTranscriptPageSuite } from './unit/tools/getVideoTranscript/createFirstTranscriptPage.ts'
import { createTranscriptStoreSuite } from './unit/tools/getVideoTranscript/createTranscriptStore.ts'
import { decideSubtitleSelectionSuite } from './unit/tools/getVideoTranscript/decideSubtitleSelection.ts'
import { fetchVideoSubtitlesSuite } from './unit/tools/getVideoTranscript/fetchVideoSubtitles.ts'
import { handleGetVideoTranscriptSuite } from './unit/tools/getVideoTranscript/handleGetVideoTranscript.ts'
import { matchSubtitleLanguageSuite } from './unit/tools/getVideoTranscript/matchSubtitleLanguage.ts'
import { readNextTranscriptPageSuite } from './unit/tools/getVideoTranscript/readNextTranscriptPage.ts'
import { getVideoTranscriptInputSchemaSuite } from './unit/tools/getVideoTranscript/schema/inputSchema.ts'
import { noMatchingSubtitlesSchemaSuite } from './unit/tools/getVideoTranscript/schema/noMatchingSubtitlesSchema.ts'
import { getVideoTranscriptOutputSchemaSuite } from './unit/tools/getVideoTranscript/schema/structuredContentSchema.ts'
import { subtitlePreferencesSchemaSuite } from './unit/tools/getVideoTranscript/schema/subtitlePreferencesSchema.ts'
import { sliceTranscriptTextSuite } from './unit/tools/getVideoTranscript/sliceTranscriptText.ts'
import { transcriptCursorCodecSuite } from './unit/tools/getVideoTranscript/transcriptCursorCodec.ts'
import { languageTagSchemaSuite } from './unit/tools/languageTagSchema.ts'
import { handleListChannelPlaylistsSuite } from './unit/tools/listChannelPlaylists/handleListChannelPlaylists.ts'
import { listChannelPlaylistsInputSchemaSuite } from './unit/tools/listChannelPlaylists/schema/inputSchema.ts'
import { listChannelPlaylistsOutputSchemaSuite } from './unit/tools/listChannelPlaylists/schema/structuredContentSchema.ts'
import { handleListCommentRepliesSuite } from './unit/tools/listCommentReplies/handleListCommentReplies.ts'
import { listCommentRepliesInputSchemaSuite } from './unit/tools/listCommentReplies/schema/inputSchema.ts'
import { listCommentRepliesOutputSchemaSuite } from './unit/tools/listCommentReplies/schema/structuredContentSchema.ts'
import { handleListCommentThreadsSuite } from './unit/tools/listCommentThreads/handleListCommentThreads.ts'
import { listCommentThreadsInputSchemaSuite } from './unit/tools/listCommentThreads/schema/inputSchema.ts'
import { listCommentThreadsOutputSchemaSuite } from './unit/tools/listCommentThreads/schema/structuredContentSchema.ts'
import { handleListConnectedChannelsSuite } from './unit/tools/listConnectedChannels/handleListConnectedChannels.ts'
import { listConnectedChannelsInputSchemaSuite } from './unit/tools/listConnectedChannels/schema/inputSchema.ts'
import { listConnectedChannelsOutputSchemaSuite } from './unit/tools/listConnectedChannels/schema/structuredContentSchema.ts'
import { handleListMyLikedVideosSuite } from './unit/tools/listMyLikedVideos/handleListMyLikedVideos.ts'
import { handleListMyPlaylistsSuite } from './unit/tools/listMyPlaylists/handleListMyPlaylists.ts'
import { listMyPlaylistsInputSchemaSuite } from './unit/tools/listMyPlaylists/schema/inputSchema.ts'
import { listMyPlaylistsOutputSchemaSuite } from './unit/tools/listMyPlaylists/schema/structuredContentSchema.ts'
import { handleListMySubscriptionsSuite } from './unit/tools/listMySubscriptions/handleListMySubscriptions.ts'
import { resolveSubscriptionPageRequestSuite } from './unit/tools/listMySubscriptions/resolveSubscriptionPageRequest.ts'
import { canRetryPlaylistReadWithOAuthSuite } from './unit/tools/listPlaylistItems/canRetryPlaylistReadWithOAuth.ts'
import { handleListPlaylistItemsSuite } from './unit/tools/listPlaylistItems/handleListPlaylistItems.ts'
import { listMatchingPlaylistItemsSuite } from './unit/tools/listPlaylistItems/listMatchingPlaylistItems.ts'
import { resolvePlaylistMatchRequestSuite } from './unit/tools/listPlaylistItems/resolvePlaylistMatchRequest.ts'
import { listPlaylistItemsInputSchemaSuite } from './unit/tools/listPlaylistItems/schema/inputSchema.ts'
import { listPlaylistItemsOutputSchemaSuite } from './unit/tools/listPlaylistItems/schema/structuredContentSchema.ts'
import { handleListVideoSubtitlesSuite } from './unit/tools/listVideoSubtitles/handleListVideoSubtitles.ts'
import { listVideoSubtitlesInputSchemaSuite } from './unit/tools/listVideoSubtitles/schema/inputSchema.ts'
import { listVideoSubtitlesOutputSchemaSuite } from './unit/tools/listVideoSubtitles/schema/structuredContentSchema.ts'
import { handleMovePlaylistItemSuite } from './unit/tools/movePlaylistItem/handleMovePlaylistItem.ts'
import { movePlaylistItemInputSchemaSuite } from './unit/tools/movePlaylistItem/schema/inputSchema.ts'
import { movePlaylistItemOutputSchemaSuite } from './unit/tools/movePlaylistItem/schema/structuredContentSchema.ts'
import { buildPlaylistPagesSuite } from './unit/tools/playlistPagination/buildPlaylistPages.ts'
import { playlistCursorCodecSuite } from './unit/tools/playlistPagination/playlistCursorCodec.ts'
import { resolvePlaylistPageRequestSuite } from './unit/tools/playlistPagination/resolvePlaylistPageRequest.ts'
import { registerToolsSuite } from './unit/tools/registerTools.ts'
import { handleRemoveVideosFromPlaylistSuite } from './unit/tools/removeVideosFromPlaylist/handleRemoveVideosFromPlaylist.ts'
import { removeVideosFromPlaylistInputSchemaSuite } from './unit/tools/removeVideosFromPlaylist/schema/inputSchema.ts'
import { removeVideosFromPlaylistOutputSchemaSuite } from './unit/tools/removeVideosFromPlaylist/schema/structuredContentSchema.ts'
import { runToolSuite } from './unit/tools/runTool.ts'
import { runWithDeadlineSuite } from './unit/tools/runWithDeadline.ts'
import { resolveSearchPageRequestSuite } from './unit/tools/searchYoutube/resolveSearchPageRequest.ts'
import { searchYoutubeInputSchemaSuite } from './unit/tools/searchYoutube/schema/inputSchema.ts'
import { searchYoutubeOutputSchemaSuite } from './unit/tools/searchYoutube/schema/structuredContentSchema.ts'
import { searchCursorCodecSuite } from './unit/tools/searchYoutube/searchCursorCodec.ts'
import { projectSubscriptionSuite } from './unit/tools/subscriptions/projectSubscription.ts'
import { handleUpdatePlaylistSuite } from './unit/tools/updatePlaylist/handleUpdatePlaylist.ts'
import { updatePlaylistInputSchemaSuite } from './unit/tools/updatePlaylist/schema/inputSchema.ts'
import { updatePlaylistOutputSchemaSuite } from './unit/tools/updatePlaylist/schema/structuredContentSchema.ts'
import { buildSubtitleListSuite } from './unit/tools/videoSubtitles/buildSubtitleList.ts'
import { checkSubtitleListSuite } from './unit/tools/videoSubtitles/checkSubtitleList.ts'
import { fetchSubtitleInventorySuite } from './unit/tools/videoSubtitles/fetchSubtitleInventory.ts'
import { runTranscriptStageSuite } from './unit/tools/videoSubtitles/runTranscriptStage.ts'
import { runWithTranscriptDeadlineSuite } from './unit/tools/videoSubtitles/runWithTranscriptDeadline.ts'
import { subtitleRowSchemaSuite } from './unit/tools/videoSubtitles/subtitleRowSchema.ts'
import { createLegacyHttpSessionRegistrySuite } from './unit/transport/createLegacyHttpSessionRegistry.ts'
import { trackLegacyHttpResponseSuite } from './unit/transport/trackLegacyHttpResponse.ts'
import { fetchDefaultAudioLanguageSuite } from './unit/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage.ts'
import { parseChannelDetailsSuite } from './unit/youtubeDataApi/channels/parseChannelDetails.ts'
import { parseChannelHandleResponseSuite } from './unit/youtubeDataApi/channels/parseChannelHandleResponse.ts'
import { parseLikedPlaylistIdSuite } from './unit/youtubeDataApi/channels/parseLikedPlaylistId.ts'
import { parseSingleChannelSuite } from './unit/youtubeDataApi/channels/parseSingleChannel.ts'
import { classifyCommentWriteResponseSuite } from './unit/youtubeDataApi/comments/classifyCommentWriteResponse.ts'
import { commentSnippetSchemaSuite } from './unit/youtubeDataApi/comments/commentSnippetSchema.ts'
import { createCommentListParamsSuite } from './unit/youtubeDataApi/comments/createCommentListParams.ts'
import { parseCommentRepliesResponseSuite } from './unit/youtubeDataApi/comments/parseCommentRepliesResponse.ts'
import { parseCommentReplyRowSuite } from './unit/youtubeDataApi/comments/parseCommentReplyRow.ts'
import { parseCommentThreadRowSuite } from './unit/youtubeDataApi/comments/parseCommentThreadRow.ts'
import { parseCommentThreadsResponseSuite } from './unit/youtubeDataApi/comments/parseCommentThreadsResponse.ts'
import { mapPlaylistInsertFailureSuite } from './unit/youtubeDataApi/mapPlaylistInsertFailure.ts'
import { mapPlaylistManagementFailureSuite } from './unit/youtubeDataApi/mapPlaylistManagementFailure.ts'
import { mapYoutubeApiErrorSuite } from './unit/youtubeDataApi/mapYoutubeApiError.ts'
import { addVideoToPlaylistSuite } from './unit/youtubeDataApi/playlists/addVideoToPlaylist.ts'
import { buildPlaylistUpdateTextSuite } from './unit/youtubeDataApi/playlists/buildPlaylistUpdateText.ts'
import { classifyPlaylistManagementResponseSuite } from './unit/youtubeDataApi/playlists/classifyPlaylistManagementResponse.ts'
import { confirmOwnedPlaylistTargetSuite } from './unit/youtubeDataApi/playlists/confirmOwnedPlaylistTarget.ts'
import { confirmPlaylistWriteTargetSuite } from './unit/youtubeDataApi/playlists/confirmPlaylistWriteTarget.ts'
import { createPlaylistSuite } from './unit/youtubeDataApi/playlists/createPlaylist.ts'
import { createPlaylistListParamsSuite } from './unit/youtubeDataApi/playlists/createPlaylistListParams.ts'
import { deletePlaylistSuite } from './unit/youtubeDataApi/playlists/deletePlaylist.ts'
import { fetchOwnedPlaylistIdsPageSuite } from './unit/youtubeDataApi/playlists/fetchOwnedPlaylistIdsPage.ts'
import { fetchPlaylistForUpdateSuite } from './unit/youtubeDataApi/playlists/fetchPlaylistForUpdate.ts'
import { fetchPlaylistItemCandidatesSuite } from './unit/youtubeDataApi/playlists/fetchPlaylistItemCandidates.ts'
import { fetchPlaylistItemCandidatesPageSuite } from './unit/youtubeDataApi/playlists/fetchPlaylistItemCandidatesPage.ts'
import { fetchPlaylistItemForMoveSuite } from './unit/youtubeDataApi/playlists/fetchPlaylistItemForMove.ts'
import { fetchPlaylistItemMembershipPageSuite } from './unit/youtubeDataApi/playlists/fetchPlaylistItemMembershipPage.ts'
import { fetchPlaylistPagesSuite } from './unit/youtubeDataApi/playlists/fetchPlaylistPages.ts'
import { findOwnedPlaylistSuite } from './unit/youtubeDataApi/playlists/findOwnedPlaylist.ts'
import { findPlaylistItemIdsInPlaylistSuite } from './unit/youtubeDataApi/playlists/findPlaylistItemIdsInPlaylist.ts'
import { isPlaylistOwnedByChannelSuite } from './unit/youtubeDataApi/playlists/isPlaylistOwnedByChannel.ts'
import { matchesPlaylistUpdateTextSuite } from './unit/youtubeDataApi/playlists/matchesPlaylistUpdateText.ts'
import { movePlaylistItemSuite } from './unit/youtubeDataApi/playlists/movePlaylistItem.ts'
import { parseChannelPlaylistRowSuite } from './unit/youtubeDataApi/playlists/parseChannelPlaylistRow.ts'
import { parseChannelPlaylistsResponseSuite } from './unit/youtubeDataApi/playlists/parseChannelPlaylistsResponse.ts'
import { parsePlaylistForUpdateSuite } from './unit/youtubeDataApi/playlists/parsePlaylistForUpdate.ts'
import { parsePlaylistResponsesSuite } from './unit/youtubeDataApi/playlists/parsePlaylistResponses.ts'
import { removePlaylistItemSuite } from './unit/youtubeDataApi/playlists/removePlaylistItem.ts'
import { sendPlaylistInsertSuite } from './unit/youtubeDataApi/playlists/sendPlaylistInsert.ts'
import { updatePlaylistSuite } from './unit/youtubeDataApi/playlists/updatePlaylist.ts'
import { requestYoutubeApiSuite } from './unit/youtubeDataApi/requestYoutubeApi.ts'
import { requestYoutubeApiCancellationSuite } from './unit/youtubeDataApi/requestYoutubeApiCancellation.ts'
import { createSearchListParamsSuite } from './unit/youtubeDataApi/search/createSearchListParams.ts'
import { parseSearchResponseSuite } from './unit/youtubeDataApi/search/parseSearchResponse.ts'
import { sendYoutubeApiRequestSuite } from './unit/youtubeDataApi/sendYoutubeApiRequest.ts'
import { parseSubscriptionsPageSuite } from './unit/youtubeDataApi/subscriptions/parseSubscriptionsPage.ts'
import { captionSchemaSuite } from './unit/youtubeDataApi/videoInfo/captionSchema.ts'
import { createVideosListParamsSuite } from './unit/youtubeDataApi/videoInfo/createVideosListParams.ts'
import { durationSchemaSuite } from './unit/youtubeDataApi/videoInfo/durationSchema.ts'
import { fetchVideosSuite } from './unit/youtubeDataApi/videoInfo/fetchVideos.ts'
import { parseVideosResponseSuite } from './unit/youtubeDataApi/videoInfo/parseVideosResponse.ts'
import { statisticCountSchemaSuite } from './unit/youtubeDataApi/videoInfo/statisticCountSchema.ts'
import { thumbnailsSchemaSuite } from './unit/youtubeDataApi/videoInfo/thumbnailsSchema.ts'
import { checkBinaryChecksumSuite } from './unit/ytDlp/binary/checkBinaryChecksum.ts'
import { downloadVerifiedBinarySuite } from './unit/ytDlp/binary/downloadVerifiedBinary.ts'
import { prepareBinarySuite } from './unit/ytDlp/binary/prepareBinary.ts'
import { ytDlpReleaseSuite } from './unit/ytDlp/binary/release.ts'
import { resolveBinaryPathSuite } from './unit/ytDlp/binary/resolveBinaryPath.ts'
import { resolveCurrentYtDlpReleaseSuite } from './unit/ytDlp/binary/resolveCurrentYtDlpRelease.ts'
import { selectYtDlpAssetSuite } from './unit/ytDlp/binary/selectYtDlpAsset.ts'
import { observeYtDlpProcessSuite } from './unit/ytDlp/process/observeYtDlpProcess.ts'
import { runYtDlpSuite } from './unit/ytDlp/process/runYtDlp.ts'
import { signalRunningYtDlpGroupSuite } from './unit/ytDlp/process/signalRunningYtDlpGroup.ts'
import { startYtDlpProcessSuite } from './unit/ytDlp/process/startYtDlpProcess.ts'
import { terminateWindowsYtDlpTreeSuite } from './unit/ytDlp/process/terminateWindowsYtDlpTree.ts'
import { assessSubtitleAvailabilitySuite } from './unit/ytDlp/subtitles/assessSubtitleAvailability.ts'
import { checkSubtitleCommandExitSuite } from './unit/ytDlp/subtitles/checkSubtitleCommandExit.ts'
import { checkSubtitleStreamSuite } from './unit/ytDlp/subtitles/checkSubtitleStream.ts'
import { classifyAutomaticCaptionUrlSuite } from './unit/ytDlp/subtitles/classifyAutomaticCaptionUrl.ts'
import { collectSubtitleCandidatesSuite } from './unit/ytDlp/subtitles/collectSubtitleCandidates.ts'
import { detectSubtitleGapsSuite } from './unit/ytDlp/subtitles/detectSubtitleGaps.ts'
import { fetchSelectedWebVttSuite } from './unit/ytDlp/subtitles/fetchSelectedWebVtt.ts'
import { fetchSubtitleInfoSuite } from './unit/ytDlp/subtitles/fetchSubtitleInfo.ts'
import { parseSubtitleInfoSuite } from './unit/ytDlp/subtitles/parseSubtitleInfo.ts'
import { selectSubtitleCandidateSuite } from './unit/ytDlp/subtitles/selectSubtitleCandidate.ts'
import { subtitleLanguageSuite } from './unit/ytDlp/subtitles/subtitleLanguage.ts'
import { convertWebVttSuite } from './unit/ytDlp/transcript/convertWebVtt.ts'
import { formatWebVttCueTextSuite } from './unit/ytDlp/transcript/formatWebVttCueText.ts'
import { parseWebVttCuesSuite } from './unit/ytDlp/transcript/parseWebVttCues.ts'
import { parseWebVttTimestampSuite } from './unit/ytDlp/transcript/parseWebVttTimestamp.ts'

/** Collect unit case definitions in publication order. */
export const unitCases = {
  config: configSuite,
  authTerminal: authTerminalSuite,
  parseCliArgs: parseCliArgsSuite,
  runAuthCli: runAuthCliSuite,
  createGoogleLoginRequest: createGoogleLoginRequestSuite,
  desktopClientConfig: desktopClientConfigSuite,
  readDesktopClientFile: readDesktopClientFileSuite,
  authStore: authStoreSuite,
  authStoreState: authStoreStateSuite,
  authStoreStateCodec: authStoreStateCodecSuite,
  beginChannelRevocation: beginChannelRevocationSuite,
  buildChannelChoices: buildChannelChoicesSuite,
  confirmActiveChannel: confirmActiveChannelSuite,
  createActiveChannelClientProvider: createActiveChannelClientProviderSuite,
  readActiveChannelAuthorization: readActiveChannelAuthorizationSuite,
  readConnectedChannels: readConnectedChannelsSuite,
  readAuthStoreState: readAuthStoreStateSuite,
  requireSelectableChannelState: requireSelectableChannelStateSuite,
  resolveAuthStore: resolveAuthStoreSuite,
  resolveLoginClientConfig: resolveLoginClientConfigSuite,
  revokeGoogleRefreshToken: revokeGoogleRefreshTokenSuite,
  parseGoogleTokenResponse: parseGoogleTokenResponseSuite,
  resolveGoogleTokenAccess: resolveGoogleTokenAccessSuite,
  youtubeAccess: youtubeAccessSuite,
  parseLoginCallback: parseLoginCallbackSuite,
  parseLoginChannel: parseLoginChannelSuite,
  saveActiveChannel: saveActiveChannelSuite,
  saveLoginChannel: saveLoginChannelSuite,
  saveRevocationProgress: saveRevocationProgressSuite,
  updateAuthStoreState: updateAuthStoreStateSuite,
  acquireWindowsAuthStoreWriteLock: acquireWindowsAuthStoreWriteLockSuite,
  createWindowsAuthStore: createWindowsAuthStoreSuite,
  createWindowsAuthStoreReader: createWindowsAuthStoreReaderSuite,
  createWindowsAuthStoreWriter: createWindowsAuthStoreWriterSuite,
  windowsAuthStoreProtection: windowsAuthStoreProtectionSuite,
  acquireWslAuthStoreWriteLock: acquireWslAuthStoreWriteLockSuite,
  createWslAuthStoreReader: createWslAuthStoreReaderSuite,
  createWslAuthStoreWriter: createWslAuthStoreWriterSuite,
  findWslAuthStoreItem: findWslAuthStoreItemSuite,
  readWslAuthStoreRecord: readWslAuthStoreRecordSuite,
  resolveWslAuthStoreCollection: resolveWslAuthStoreCollectionSuite,
  wslAuthStore: wslAuthStoreSuite,
  message: messageSuite,
  truncateText: truncateTextSuite,
  summarizeCause: summarizeCauseSuite,
  redactLogLine: redactLogLineSuite,
  formatValidationIssues: formatValidationIssuesSuite,
  buildAnalysisRequest: buildAnalysisRequestSuite,
  classifyGeminiError: classifyGeminiErrorSuite,
  createGeminiVideoAnalyzer: createGeminiVideoAnalyzerSuite,
  parseAnalysisResponse: parseAnalysisResponseSuite,
  readAnalysisUsage: readAnalysisUsageSuite,
  createAppErrorClass: createAppErrorClassSuite,
  genericResult: genericResultSuite,
  errorParams: errorParamsSuite,
  appError: appErrorSuite,
  result: resultSuite,
  mcpServerLifecycle: mcpServerLifecycleSuite,
  processShutdown: processShutdownSuite,
  createDuplicateErrorCheck: createDuplicateErrorCheckSuite,
  runApplication: runApplicationSuite,
  createLogging: createLoggingSuite,
  logger: loggerSuite,
  loggingConfig: loggingConfigSuite,
  formatRecord: formatRecordSuite,
  handleAddVideosToPlaylist: handleAddVideosToPlaylistSuite,
  addVideosToPlaylistInputSchema: addVideosToPlaylistInputSchemaSuite,
  addVideosToPlaylistOutputSchema: addVideosToPlaylistOutputSchemaSuite,
  analysisLimits: analysisLimitsSuite,
  handleAnalyzeVideo: handleAnalyzeVideoSuite,
  resolveAnalysisRange: resolveAnalysisRangeSuite,
  analyzeVideoInputSchema: analyzeVideoInputSchemaSuite,
  analyzeVideoOutputSchema: analyzeVideoOutputSchemaSuite,
  prepareChannelInputs: prepareChannelInputsSuite,
  projectChannelInfo: projectChannelInfoSuite,
  commentCursorCodec: commentCursorCodecSuite,
  resolveCommentPageRequest: resolveCommentPageRequestSuite,
  commentWriteInputSchemas: commentWriteInputSchemasSuite,
  normalizeCommentWrite: normalizeCommentWriteSuite,
  commentWriteOutputSchemas: commentWriteOutputSchemasSuite,
  handleCreatePlaylist: handleCreatePlaylistSuite,
  createPlaylistInputSchema: createPlaylistInputSchemaSuite,
  createPlaylistOutputSchema: createPlaylistOutputSchemaSuite,
  createPlaylistItemIdSchema: createPlaylistItemIdSchemaSuite,
  createToolDependencies: createToolDependenciesSuite,
  handleDeletePlaylist: handleDeletePlaylistSuite,
  deletePlaylistInputSchema: deletePlaylistInputSchemaSuite,
  deletePlaylistOutputSchema: deletePlaylistOutputSchemaSuite,
  getToolRequestSignal: getToolRequestSignalSuite,
  languageTagSchema: languageTagSchemaSuite,
  handleMovePlaylistItem: handleMovePlaylistItemSuite,
  movePlaylistItemInputSchema: movePlaylistItemInputSchemaSuite,
  movePlaylistItemOutputSchema: movePlaylistItemOutputSchemaSuite,
  registerTools: registerToolsSuite,
  handleRemoveVideosFromPlaylist: handleRemoveVideosFromPlaylistSuite,
  removeVideosFromPlaylistInputSchema: removeVideosFromPlaylistInputSchemaSuite,
  removeVideosFromPlaylistOutputSchema: removeVideosFromPlaylistOutputSchemaSuite,
  runTool: runToolSuite,
  runWithDeadline: runWithDeadlineSuite,
  searchYoutubeInputSchema: searchYoutubeInputSchemaSuite,
  searchYoutubeOutputSchema: searchYoutubeOutputSchemaSuite,
  resolveSearchPageRequest: resolveSearchPageRequestSuite,
  searchCursorCodec: searchCursorCodecSuite,
  projectSubscription: projectSubscriptionSuite,
  handleUpdatePlaylist: handleUpdatePlaylistSuite,
  updatePlaylistInputSchema: updatePlaylistInputSchemaSuite,
  updatePlaylistOutputSchema: updatePlaylistOutputSchemaSuite,
  lookupSubscriptions: lookupSubscriptionsSuite,
  handleCheckMySubscriptions: handleCheckMySubscriptionsSuite,
  handleGetChannelInfo: handleGetChannelInfoSuite,
  handleGetMyChannelInfo: handleGetMyChannelInfoSuite,
  handleGetVideoInfo: handleGetVideoInfoSuite,
  handleGetVideoTranscript: handleGetVideoTranscriptSuite,
  transcriptCursorCodec: transcriptCursorCodecSuite,
  buildTranscriptPage: buildTranscriptPageSuite,
  countTranscriptJsonCharacters: countTranscriptJsonCharactersSuite,
  createTranscriptStore: createTranscriptStoreSuite,
  createFirstTranscriptPage: createFirstTranscriptPageSuite,
  readNextTranscriptPage: readNextTranscriptPageSuite,
  getVideoTranscriptInputSchema: getVideoTranscriptInputSchemaSuite,
  subtitlePreferencesSchema: subtitlePreferencesSchemaSuite,
  matchSubtitleLanguage: matchSubtitleLanguageSuite,
  decideSubtitleSelection: decideSubtitleSelectionSuite,
  noMatchingSubtitlesSchema: noMatchingSubtitlesSchemaSuite,
  handleListChannelPlaylists: handleListChannelPlaylistsSuite,
  listChannelPlaylistsInputSchema: listChannelPlaylistsInputSchemaSuite,
  listChannelPlaylistsOutputSchema: listChannelPlaylistsOutputSchemaSuite,
  handleListCommentReplies: handleListCommentRepliesSuite,
  listCommentRepliesInputSchema: listCommentRepliesInputSchemaSuite,
  listCommentRepliesOutputSchema: listCommentRepliesOutputSchemaSuite,
  handleListCommentThreads: handleListCommentThreadsSuite,
  listCommentThreadsInputSchema: listCommentThreadsInputSchemaSuite,
  listCommentThreadsOutputSchema: listCommentThreadsOutputSchemaSuite,
  handleListConnectedChannels: handleListConnectedChannelsSuite,
  listConnectedChannelsInputSchema: listConnectedChannelsInputSchemaSuite,
  listConnectedChannelsOutputSchema: listConnectedChannelsOutputSchemaSuite,
  handleListMyLikedVideos: handleListMyLikedVideosSuite,
  handleListMyPlaylists: handleListMyPlaylistsSuite,
  listMyPlaylistsInputSchema: listMyPlaylistsInputSchemaSuite,
  listMyPlaylistsOutputSchema: listMyPlaylistsOutputSchemaSuite,
  handleListMySubscriptions: handleListMySubscriptionsSuite,
  resolveSubscriptionPageRequest: resolveSubscriptionPageRequestSuite,
  canRetryPlaylistReadWithOAuth: canRetryPlaylistReadWithOAuthSuite,
  handleListPlaylistItems: handleListPlaylistItemsSuite,
  listMatchingPlaylistItems: listMatchingPlaylistItemsSuite,
  resolvePlaylistMatchRequest: resolvePlaylistMatchRequestSuite,
  listPlaylistItemsInputSchema: listPlaylistItemsInputSchemaSuite,
  listPlaylistItemsOutputSchema: listPlaylistItemsOutputSchemaSuite,
  handleListVideoSubtitles: handleListVideoSubtitlesSuite,
  listVideoSubtitlesInputSchema: listVideoSubtitlesInputSchemaSuite,
  listVideoSubtitlesOutputSchema: listVideoSubtitlesOutputSchemaSuite,
  buildPlaylistPages: buildPlaylistPagesSuite,
  playlistCursorCodec: playlistCursorCodecSuite,
  resolvePlaylistPageRequest: resolvePlaylistPageRequestSuite,
  getVideoTranscriptOutputSchema: getVideoTranscriptOutputSchemaSuite,
  sliceTranscriptText: sliceTranscriptTextSuite,
  durationSchema: durationSchemaSuite,
  parseChannelDetails: parseChannelDetailsSuite,
  parseChannelHandleResponse: parseChannelHandleResponseSuite,
  parseLikedPlaylistId: parseLikedPlaylistIdSuite,
  parseSingleChannel: parseSingleChannelSuite,
  classifyCommentWriteResponse: classifyCommentWriteResponseSuite,
  commentSnippetSchema: commentSnippetSchemaSuite,
  createCommentListParams: createCommentListParamsSuite,
  parseCommentRepliesResponse: parseCommentRepliesResponseSuite,
  parseCommentReplyRow: parseCommentReplyRowSuite,
  parseCommentThreadRow: parseCommentThreadRowSuite,
  parseCommentThreadsResponse: parseCommentThreadsResponseSuite,
  addVideoToPlaylist: addVideoToPlaylistSuite,
  buildPlaylistUpdateText: buildPlaylistUpdateTextSuite,
  classifyPlaylistManagementResponse: classifyPlaylistManagementResponseSuite,
  confirmOwnedPlaylistTarget: confirmOwnedPlaylistTargetSuite,
  confirmPlaylistWriteTarget: confirmPlaylistWriteTargetSuite,
  createPlaylist: createPlaylistSuite,
  createPlaylistListParams: createPlaylistListParamsSuite,
  deletePlaylist: deletePlaylistSuite,
  fetchOwnedPlaylistIdsPage: fetchOwnedPlaylistIdsPageSuite,
  fetchPlaylistForUpdate: fetchPlaylistForUpdateSuite,
  fetchPlaylistItemCandidates: fetchPlaylistItemCandidatesSuite,
  fetchPlaylistItemCandidatesPage: fetchPlaylistItemCandidatesPageSuite,
  fetchPlaylistItemForMove: fetchPlaylistItemForMoveSuite,
  fetchPlaylistItemMembershipPage: fetchPlaylistItemMembershipPageSuite,
  fetchPlaylistPages: fetchPlaylistPagesSuite,
  findOwnedPlaylist: findOwnedPlaylistSuite,
  findPlaylistItemIdsInPlaylist: findPlaylistItemIdsInPlaylistSuite,
  isPlaylistOwnedByChannel: isPlaylistOwnedByChannelSuite,
  matchesPlaylistUpdateText: matchesPlaylistUpdateTextSuite,
  movePlaylistItem: movePlaylistItemSuite,
  parseChannelPlaylistRow: parseChannelPlaylistRowSuite,
  parseChannelPlaylistsResponse: parseChannelPlaylistsResponseSuite,
  parsePlaylistForUpdate: parsePlaylistForUpdateSuite,
  parsePlaylistResponses: parsePlaylistResponsesSuite,
  removePlaylistItem: removePlaylistItemSuite,
  sendPlaylistInsert: sendPlaylistInsertSuite,
  updatePlaylist: updatePlaylistSuite,
  createSearchListParams: createSearchListParamsSuite,
  parseSearchResponse: parseSearchResponseSuite,
  parseSubscriptionsPage: parseSubscriptionsPageSuite,
  createVideosListParams: createVideosListParamsSuite,
  createLegacyHttpSessionRegistry: createLegacyHttpSessionRegistrySuite,
  trackLegacyHttpResponse: trackLegacyHttpResponseSuite,
  requestYoutubeApi: requestYoutubeApiSuite,
  sendYoutubeApiRequest: sendYoutubeApiRequestSuite,
  mapPlaylistInsertFailure: mapPlaylistInsertFailureSuite,
  mapPlaylistManagementFailure: mapPlaylistManagementFailureSuite,
  mapYoutubeApiError: mapYoutubeApiErrorSuite,
  normalizeChannelReference: normalizeChannelReferenceSuite,
  normalizePlaylistId: normalizePlaylistIdSuite,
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
  checkSubtitleCommandExit: checkSubtitleCommandExitSuite,
  detectSubtitleGaps: detectSubtitleGapsSuite,
  fetchSubtitleInfo: fetchSubtitleInfoSuite,
  classifyAutomaticCaptionUrl: classifyAutomaticCaptionUrlSuite,
  collectSubtitleCandidates: collectSubtitleCandidatesSuite,
  buildSubtitleList: buildSubtitleListSuite,
  checkSubtitleList: checkSubtitleListSuite,
  subtitleRowSchema: subtitleRowSchemaSuite,
  checkSubtitleStream: checkSubtitleStreamSuite,
  assessSubtitleAvailability: assessSubtitleAvailabilitySuite,
  selectSubtitleCandidate: selectSubtitleCandidateSuite,
  subtitleLanguage: subtitleLanguageSuite,
  fetchSelectedWebVtt: fetchSelectedWebVttSuite,
  fetchSubtitleInventory: fetchSubtitleInventorySuite,
  fetchVideoSubtitles: fetchVideoSubtitlesSuite,
  runTranscriptStage: runTranscriptStageSuite,
  runWithTranscriptDeadline: runWithTranscriptDeadlineSuite,
  parseWebVttTimestamp: parseWebVttTimestampSuite,
  parseWebVttCues: parseWebVttCuesSuite,
  formatWebVttCueText: formatWebVttCueTextSuite,
  convertWebVtt: convertWebVttSuite,
  caseCatalog: caseCatalogSuite,
  caseRender: caseRenderSuite,
  caseCheck: caseCheckSuite,
} as const satisfies CaseCatalog
