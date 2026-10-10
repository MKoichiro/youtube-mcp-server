export type VideoInfo = {
  videoId: string
  title: null | string
  channelId: null | string
  channelTitle: null | string
  description: null | string
  publishedDate: null | Date
  durationSeconds: null | number
  thumbnails: null | Thumbnail[]
  normalizedVideoUrl: string
}

export type Thumbnail = {
  url: string
  width: null | number
  height: null | number
}
