/** MCP のリリースごとに検証し，固定する yt-dlp の版． */
export const YT_DLP_VERSION = '2026.10.26'

/** 指定版の公式 SHA2-256SUMS に記載された，単体実行ファイルの照合値． */
export const SHA256_BY_ASSET = {
  'yt-dlp_linux': '767ba9dce7052aa196f8b12652f433d76de128ba168966fa84b6394d5e6c6795',
  'yt-dlp_linux_aarch64': 'e87e9533e89fe5889abaa21f5114dfe7756d6aa6219b83551add04d48b18e483',
  'yt-dlp_musllinux': 'e97a4dd919221d233e7720e18fa3f66db60fbd1d8c0846bf6deb8e88e04475a8',
  'yt-dlp_musllinux_aarch64': 'ea97b8564667f3cabc334c3216526de39bc684e99815ecf07b6642f4cba8af4d',
  'yt-dlp_macos': '0f922c15ccc0b83eefa1c8bc9104e434318c4bf16e408e1ee93b7745a6efe0aa',
  'yt-dlp.exe': 'f5389d3698ecde4ef06f4e6b1ce0294fe9ac1396228c8990b8d3416d6d177a7d',
  'yt-dlp_arm64.exe': '0066dbac3c124028e2dcae2a197fccee33cd91f456313d24f7af89fd54590e98',
} as const

/** 照合値を登録した配布ファイル名． */
export type YtDlpAssetName = keyof typeof SHA256_BY_ASSET

/** 実行ファイルの取得と完全性の検証に渡す情報． */
export type YtDlpRelease = {
  readonly version: string
  readonly fileName: YtDlpAssetName
  readonly sha256: string
  readonly downloadUrl: string
}

/**
 * 選択済みの配布ファイル名から，指定版の取得情報を作る．
 *
 * @remarks
 * OS・CPU に適合する配布物の選択と，ダウンロードは行わない．
 */
export const getYtDlpRelease = (fileName: YtDlpAssetName): YtDlpRelease => ({
  version: YT_DLP_VERSION,
  fileName,
  sha256: SHA256_BY_ASSET[fileName],
  downloadUrl: `https://github.com/yt-dlp/yt-dlp/releases/download/${YT_DLP_VERSION}/${fileName}`,
})
