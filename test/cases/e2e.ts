import { analyzeVideoSuite } from './e2e/analyzeVideo.ts'
import { authCliSuite } from './e2e/authCli.ts'
import { channelSubscriptionsSuite } from './e2e/channelSubscriptions.ts'
import { commentListingsAndMoveSuite } from './e2e/commentListingsAndMove.ts'
import { commentWritesSuite } from './e2e/commentWrites.ts'
import { httpSuite } from './e2e/http.ts'
import { httpShutdownSuite } from './e2e/httpShutdown.ts'
import { playlistManagementSuite } from './e2e/playlistManagement.ts'
import { searchYoutubeSuite } from './e2e/searchYoutube.ts'
import { serverSuite } from './e2e/server.ts'
import { shutdownSuite } from './e2e/shutdown.ts'
import type { CaseCatalog } from './types.ts'

/** Collect end-to-end case definitions in publication order. */
export const e2eCases = {
  analyzeVideo: analyzeVideoSuite,
  authCli: authCliSuite,
  channelSubscriptions: channelSubscriptionsSuite,
  commentListingsAndMove: commentListingsAndMoveSuite,
  commentWrites: commentWritesSuite,
  http: httpSuite,
  httpShutdown: httpShutdownSuite,
  playlistManagement: playlistManagementSuite,
  searchYoutube: searchYoutubeSuite,
  server: serverSuite,
  shutdown: shutdownSuite,
} as const satisfies CaseCatalog
