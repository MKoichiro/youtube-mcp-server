import type { SubtitleInfo } from '#src/ytDlp/subtitles/parseSubtitleInfo'
import { YTF } from '#test/fixtures/youtube'

const endpoint = 'https://www.youtube.com/api/timedtext?'

/** French uploader subtitles, two original English tags, and a machine translation into French. */
export const frenchAndEnglishSubtitles = {
  id: YTF.VIDEO_ID.DEFAULT,
  live_status: 'not_live',
  subtitles: {
    fr: [{ ext: 'srv3', url: endpoint + 'lang=fr' }],
  },
  automatic_captions: {
    'en-orig': [{ ext: 'vtt', url: endpoint + 'kind=asr&lang=en' }],
    en: [{ ext: 'vtt', url: endpoint + 'kind=asr&lang=en' }],
    fr: [{ ext: 'vtt', url: endpoint + 'kind=asr&lang=en&tlang=fr' }],
  },
} satisfies SubtitleInfo
