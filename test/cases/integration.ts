import { createActiveChannelClientProviderSuite } from './integration/auth/channelAccess/createActiveChannelClientProvider.ts'
import { refreshActiveChannelAuthorizationSuite } from './integration/auth/channelAccess/refreshActiveChannelAuthorization.ts'
import { runChannelSelectionSuite } from './integration/auth/channelSelection/runChannelSelection.ts'
import { handleLoginCallbackRequestSuite } from './integration/auth/login/callback/handleLoginCallbackRequest.ts'
import { startLoginCallbackListenerSuite } from './integration/auth/login/callback/startLoginCallbackListener.ts'
import { completeChannelLoginSuite } from './integration/auth/login/completeChannelLogin.ts'
import { exchangeGoogleLoginCodeSuite } from './integration/auth/login/exchangeGoogleLoginCode.ts'
import { fetchLoginChannelSuite } from './integration/auth/login/fetchLoginChannel.ts'
import { resolveLoginRefreshTokenSuite } from './integration/auth/login/resolveLoginRefreshToken.ts'
import { runChannelLoginSuite } from './integration/auth/login/runChannelLogin.ts'
import { runChannelLogoutSuite } from './integration/auth/logout/runChannelLogout.ts'
import { wslAuthStoreLockSuite } from './integration/auth/store/wsl/acquireWslAuthStoreWriteLock.ts'
import { wslSecretServiceWriteSuite } from './integration/auth/store/wsl/createWslAuthStoreWriter.ts'
import { wslSecretServiceSuite } from './integration/auth/store/wsl/readWslAuthStoreRecord.ts'
import { wslAuthStoreSuite } from './integration/auth/store/wsl/wslAuthStore.ts'
import { refreshGoogleAccessTokenSuite } from './integration/auth/tokenRefresh/refreshGoogleAccessToken.ts'
import { caseCheckSuite } from './integration/cases/check.ts'
import { runAuthCommandSuite } from './integration/cli/runAuthCommand.ts'
import { eslintSuite } from './integration/config/eslint.ts'
import { npmPackSuite } from './integration/config/npmPack.ts'
import { buildAnalysisRequestSuite } from './integration/gemini/buildAnalysisRequest.ts'
import { classifyGeminiErrorSuite } from './integration/gemini/classifyGeminiError.ts'
import { createGeminiClientSuite } from './integration/gemini/createGeminiClient.ts'
import { createGeminiVideoAnalyzerSuite } from './integration/gemini/createGeminiVideoAnalyzer.ts'
import { loggingSuite } from './integration/logging/logger.ts'
import { runHttpServerSuite } from './integration/runtime/runHttpServer.ts'
import { createMcpServerSuite } from './integration/server/createMcpServer.ts'
import { registerAddVideosToPlaylistSuite } from './integration/tools/addVideosToPlaylist/registerAddVideosToPlaylist.ts'
import { registerAnalyzeVideoSuite } from './integration/tools/analyzeVideo/registerAnalyzeVideo.ts'
import { handleCheckMySubscriptionsSuite } from './integration/tools/checkMySubscriptions/handleCheckMySubscriptions.ts'
import { registerCommentListingsSuite } from './integration/tools/commentPagination/registerCommentListings.ts'
import { handleCommentWriteSuite } from './integration/tools/commentWrite/handleCommentWrite.ts'
import { prepareCommentWriteSuite } from './integration/tools/commentWrite/prepareCommentWrite.ts'
import { registerCreatePlaylistSuite } from './integration/tools/createPlaylist/registerCreatePlaylist.ts'
import { handleDeletePlaylistSuite } from './integration/tools/deletePlaylist/handleDeletePlaylist.ts'
import { registerDeletePlaylistSuite } from './integration/tools/deletePlaylist/registerDeletePlaylist.ts'
import { handleGetChannelInfoSuite } from './integration/tools/getChannelInfo/handleGetChannelInfo.ts'
import { getVideoInfoCancellationSuite } from './integration/tools/getVideoInfo/getVideoInfoCancellation.ts'
import { handleGetVideoInfoSuite } from './integration/tools/getVideoInfo/handleGetVideoInfo.ts'
import { registerGetVideoInfoSuite } from './integration/tools/getVideoInfo/registerGetVideoInfo.ts'
import { registerGetVideoTranscriptSuite } from './integration/tools/getVideoTranscript/registerGetVideoTranscript.ts'
import { transcriptPaginationSuite } from './integration/tools/getVideoTranscript/transcriptPagination.ts'
import { handleListChannelPlaylistsSuite } from './integration/tools/listChannelPlaylists/handleListChannelPlaylists.ts'
import { registerListChannelPlaylistsSuite } from './integration/tools/listChannelPlaylists/registerListChannelPlaylists.ts'
import { handleListMyLikedVideosSuite } from './integration/tools/listMyLikedVideos/handleListMyLikedVideos.ts'
import { registerListMyLikedVideosSuite } from './integration/tools/listMyLikedVideos/registerListMyLikedVideos.ts'
import { registerListMyPlaylistsSuite } from './integration/tools/listMyPlaylists/registerListMyPlaylists.ts'
import { handleListMySubscriptionsSuite } from './integration/tools/listMySubscriptions/handleListMySubscriptions.ts'
import { listMatchingPlaylistItemsSuite } from './integration/tools/listPlaylistItems/listMatchingPlaylistItems.ts'
import { registerListPlaylistItemsSuite } from './integration/tools/listPlaylistItems/registerListPlaylistItems.ts'
import { handleMovePlaylistItemSuite } from './integration/tools/movePlaylistItem/handleMovePlaylistItem.ts'
import { registerMovePlaylistItemSuite } from './integration/tools/movePlaylistItem/registerMovePlaylistItem.ts'
import { playlistPaginationSuite } from './integration/tools/playlistPagination/playlistPagination.ts'
import { registerChannelSubscriptionsSuite } from './integration/tools/registerChannelSubscriptions.ts'
import { registerToolCancellationSuite } from './integration/tools/registerToolCancellation.ts'
import { registerVideoSubtitlesSuite } from './integration/tools/registerVideoSubtitles.ts'
import { handleRemoveVideosFromPlaylistSuite } from './integration/tools/removeVideosFromPlaylist/handleRemoveVideosFromPlaylist.ts'
import { registerRemoveVideosFromPlaylistSuite } from './integration/tools/removeVideosFromPlaylist/registerRemoveVideosFromPlaylist.ts'
import { handleSearchYoutubeSuite } from './integration/tools/searchYoutube/handleSearchYoutube.ts'
import { registerSearchYoutubeSuite } from './integration/tools/searchYoutube/registerSearchYoutube.ts'
import { handleUpdatePlaylistSuite } from './integration/tools/updatePlaylist/handleUpdatePlaylist.ts'
import { registerUpdatePlaylistSuite } from './integration/tools/updatePlaylist/registerUpdatePlaylist.ts'
import { connectLegacyHttpSessionSuite } from './integration/transport/connectLegacyHttpSession.ts'
import { createRoutedMcpHttpHandlerSuite } from './integration/transport/createRoutedMcpHttpHandler.ts'
import { httpTransportSuite } from './integration/transport/http.ts'
import { trackLegacyHttpResponseSuite } from './integration/transport/trackLegacyHttpResponse.ts'
import { fetchChannelDetailsSuite } from './integration/youtubeDataApi/channels/fetchChannelDetails.ts'
import { fetchChannelIdForHandleSuite } from './integration/youtubeDataApi/channels/fetchChannelIdForHandle.ts'
import { fetchChannelTitlesSuite } from './integration/youtubeDataApi/channels/fetchChannelTitles.ts'
import { fetchExistingChannelIdsSuite } from './integration/youtubeDataApi/channels/fetchExistingChannelIds.ts'
import { fetchLikedPlaylistIdSuite } from './integration/youtubeDataApi/channels/fetchLikedPlaylistId.ts'
import { fetchCommentByIdSuite } from './integration/youtubeDataApi/comments/fetchCommentById.ts'
import { fetchCommentRepliesPageSuite } from './integration/youtubeDataApi/comments/fetchCommentRepliesPage.ts'
import { fetchCommentThreadByIdSuite } from './integration/youtubeDataApi/comments/fetchCommentThreadById.ts'
import { fetchCommentThreadsPageSuite } from './integration/youtubeDataApi/comments/fetchCommentThreadsPage.ts'
import { commentWriteHttpSuite } from './integration/youtubeDataApi/comments/sendCommentWrite.ts'
import { classifyPlaylistManagementResponseSuite } from './integration/youtubeDataApi/playlists/classifyPlaylistManagementResponse.ts'
import { deletePlaylistSuite } from './integration/youtubeDataApi/playlists/deletePlaylist.ts'
import { fetchChannelPlaylistsPageSuite } from './integration/youtubeDataApi/playlists/fetchChannelPlaylistsPage.ts'
import { fetchPlaylistForUpdateSuite } from './integration/youtubeDataApi/playlists/fetchPlaylistForUpdate.ts'
import { fetchPlaylistItemMembershipPageSuite } from './integration/youtubeDataApi/playlists/fetchPlaylistItemMembershipPage.ts'
import { findPlaylistItemIdsInPlaylistSuite } from './integration/youtubeDataApi/playlists/findPlaylistItemIdsInPlaylist.ts'
import { movePlaylistItemSuite } from './integration/youtubeDataApi/playlists/movePlaylistItem.ts'
import { removePlaylistItemSuite } from './integration/youtubeDataApi/playlists/removePlaylistItem.ts'
import { playlistInsertHttpSuite } from './integration/youtubeDataApi/playlists/sendPlaylistInsert.ts'
import { updatePlaylistSuite } from './integration/youtubeDataApi/playlists/updatePlaylist.ts'
import { fetchSearchPageSuite } from './integration/youtubeDataApi/search/fetchSearchPage.ts'
import { fetchSubscriptionsPageSuite } from './integration/youtubeDataApi/subscriptions/fetchSubscriptionsPage.ts'
import { youtubeClientSuite } from './integration/youtubeDataApi/youtubeClient.ts'
import type { CaseCatalog } from './types.ts'

/** Collect integration case definitions in publication order. */
export const integrationCases = {
  completeChannelLogin: completeChannelLoginSuite,
  createActiveChannelClientProvider: createActiveChannelClientProviderSuite,
  exchangeGoogleLoginCode: exchangeGoogleLoginCodeSuite,
  fetchLoginChannel: fetchLoginChannelSuite,
  handleLoginCallbackRequest: handleLoginCallbackRequestSuite,
  refreshActiveChannelAuthorization: refreshActiveChannelAuthorizationSuite,
  refreshGoogleAccessToken: refreshGoogleAccessTokenSuite,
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
  npmPack: npmPackSuite,
  buildAnalysisRequest: buildAnalysisRequestSuite,
  classifyGeminiError: classifyGeminiErrorSuite,
  createGeminiClient: createGeminiClientSuite,
  createGeminiVideoAnalyzer: createGeminiVideoAnalyzerSuite,
  logging: loggingSuite,
  createMcpServer: createMcpServerSuite,
  runHttpServer: runHttpServerSuite,
  handleCheckMySubscriptions: handleCheckMySubscriptionsSuite,
  handleGetChannelInfo: handleGetChannelInfoSuite,
  handleGetVideoInfo: handleGetVideoInfoSuite,
  handleListChannelPlaylists: handleListChannelPlaylistsSuite,
  handleListMyLikedVideos: handleListMyLikedVideosSuite,
  handleListMySubscriptions: handleListMySubscriptionsSuite,
  listMatchingPlaylistItems: listMatchingPlaylistItemsSuite,
  handleDeletePlaylist: handleDeletePlaylistSuite,
  handleMovePlaylistItem: handleMovePlaylistItemSuite,
  handleRemoveVideosFromPlaylist: handleRemoveVideosFromPlaylistSuite,
  handleSearchYoutube: handleSearchYoutubeSuite,
  handleUpdatePlaylist: handleUpdatePlaylistSuite,
  handleCommentWrite: handleCommentWriteSuite,
  prepareCommentWrite: prepareCommentWriteSuite,
  registerAddVideosToPlaylist: registerAddVideosToPlaylistSuite,
  registerAnalyzeVideo: registerAnalyzeVideoSuite,
  registerCommentListings: registerCommentListingsSuite,
  registerCreatePlaylist: registerCreatePlaylistSuite,
  registerDeletePlaylist: registerDeletePlaylistSuite,
  registerGetVideoInfo: registerGetVideoInfoSuite,
  registerGetVideoTranscript: registerGetVideoTranscriptSuite,
  registerListChannelPlaylists: registerListChannelPlaylistsSuite,
  registerListMyLikedVideos: registerListMyLikedVideosSuite,
  registerListMyPlaylists: registerListMyPlaylistsSuite,
  registerListPlaylistItems: registerListPlaylistItemsSuite,
  registerMovePlaylistItem: registerMovePlaylistItemSuite,
  registerRemoveVideosFromPlaylist: registerRemoveVideosFromPlaylistSuite,
  registerSearchYoutube: registerSearchYoutubeSuite,
  registerChannelSubscriptions: registerChannelSubscriptionsSuite,
  registerToolCancellation: registerToolCancellationSuite,
  registerVideoSubtitles: registerVideoSubtitlesSuite,
  registerUpdatePlaylist: registerUpdatePlaylistSuite,
  transcriptPagination: transcriptPaginationSuite,
  playlistPagination: playlistPaginationSuite,
  connectLegacyHttpSession: connectLegacyHttpSessionSuite,
  createRoutedMcpHttpHandler: createRoutedMcpHttpHandlerSuite,
  httpTransport: httpTransportSuite,
  trackLegacyHttpResponse: trackLegacyHttpResponseSuite,
  fetchChannelDetails: fetchChannelDetailsSuite,
  fetchChannelIdForHandle: fetchChannelIdForHandleSuite,
  fetchChannelTitles: fetchChannelTitlesSuite,
  fetchExistingChannelIds: fetchExistingChannelIdsSuite,
  fetchLikedPlaylistId: fetchLikedPlaylistIdSuite,
  fetchCommentById: fetchCommentByIdSuite,
  fetchCommentRepliesPage: fetchCommentRepliesPageSuite,
  fetchCommentThreadById: fetchCommentThreadByIdSuite,
  fetchCommentThreadsPage: fetchCommentThreadsPageSuite,
  commentWriteHttp: commentWriteHttpSuite,
  classifyPlaylistManagementResponse: classifyPlaylistManagementResponseSuite,
  deletePlaylist: deletePlaylistSuite,
  fetchChannelPlaylistsPage: fetchChannelPlaylistsPageSuite,
  fetchPlaylistForUpdate: fetchPlaylistForUpdateSuite,
  fetchPlaylistItemMembershipPage: fetchPlaylistItemMembershipPageSuite,
  findPlaylistItemIdsInPlaylist: findPlaylistItemIdsInPlaylistSuite,
  movePlaylistItem: movePlaylistItemSuite,
  removePlaylistItem: removePlaylistItemSuite,
  playlistInsertHttp: playlistInsertHttpSuite,
  updatePlaylist: updatePlaylistSuite,
  fetchSearchPage: fetchSearchPageSuite,
  fetchSubscriptionsPage: fetchSubscriptionsPageSuite,
  youtubeClient: youtubeClientSuite,
} as const satisfies CaseCatalog
