import { config } from './config.js';
import { AppError, mapExtractorError } from './errors.js';
import { captureThumbnailDataUrl, probeRemoteMedia } from './ffmpeg.js';
import { formatBytes, formatDuration } from './filename.js';
import { runCommand } from './process.js';
import type { DownloadMode, VideoMetadata } from './types.js';
import { assertSafeUrl } from './urlSafety.js';

export interface YtDlpInfo {
  id?: string;
  title?: string;
  fulltitle?: string;
  thumbnail?: string;
  duration?: number;
  extractor?: string;
  extractor_key?: string;
  webpage_url?: string;
  original_url?: string;
  uploader?: string;
  channel?: string;
  creator?: string;
  width?: number;
  height?: number;
  filesize?: number;
  filesize_approx?: number;
  tbr?: number;
  ext?: string;
  is_live?: boolean;
  live_status?: string;
  _type?: string;
}

const WATERMARK_FREE_FORMAT =
  "bv*[format_note!*=watermark][format_note!*=Watermark]+ba/b[format_note!*=watermark][format_note!*=Watermark]/bv*+ba/b";

function sourceName(info: YtDlpInfo): string {
  const key = (info.extractor_key || info.extractor || 'Web').replace(/[_-]+/g, ' ');
  if (/youtube/i.test(key)) return 'YouTube';
  if (/tiktok/i.test(key)) return 'TikTok';
  if (/instagram/i.test(key)) return 'Instagram';
  if (/twitter|x\.com/i.test(key)) return 'X';
  if (/facebook/i.test(key)) return 'Facebook';
  if (/reddit/i.test(key)) return 'Reddit';
  if (/vimeo/i.test(key)) return 'Vimeo';
  if (/wikimedia/i.test(key)) return 'Wikimedia';
  if (/generic/i.test(key)) return 'Web';
  return key.replace(/\b\w/g, (char) => char.toUpperCase());
}

function estimateFilesize(info: YtDlpInfo): number | null {
  if (typeof info.filesize === 'number' && info.filesize > 0) return info.filesize;
  if (typeof info.filesize_approx === 'number' && info.filesize_approx > 0) return info.filesize_approx;
  if (typeof info.tbr === 'number' && typeof info.duration === 'number' && info.tbr > 0 && info.duration > 0) {
    return Math.round((info.tbr * 1000 * info.duration) / 8);
  }
  return null;
}

export function mapYtDlpInfo(info: YtDlpInfo, originalUrl: string): VideoMetadata {
  if (info._type === 'playlist') {
    throw new AppError('Playlists are not supported. Paste a single video link.', 422, 'playlist');
  }

  if (info.is_live || info.live_status === 'is_live' || info.live_status === 'is_upcoming') {
    throw new AppError('Live videos and premieres are not supported.', 422, 'live_unsupported');
  }

  const duration = typeof info.duration === 'number' ? info.duration : null;
  if (duration !== null && duration > config.maxDurationSeconds) {
    throw new AppError(
      `This video is longer than the ${Math.round(config.maxDurationSeconds / 60)} minute limit.`,
      413,
      'too_long',
    );
  }

  const filesizeApprox = estimateFilesize(info);
  if (filesizeApprox !== null && filesizeApprox > config.maxFilesizeBytes * 2) {
    throw new AppError('This video is larger than Void currently allows.', 413, 'too_large');
  }

  const title = (info.title || info.fulltitle || 'Untitled video').trim();
  const thumbnail = typeof info.thumbnail === 'string' && /^https?:\/\//i.test(info.thumbnail) ? info.thumbnail : null;

  return {
    id: String(info.id || 'video'),
    title,
    thumbnail,
    duration,
    durationLabel: formatDuration(duration) ?? null,
    source: sourceName(info),
    uploader: info.uploader || info.channel || info.creator || null,
    originalUrl: info.webpage_url || info.original_url || originalUrl,
    width: typeof info.width === 'number' ? info.width : null,
    height: typeof info.height === 'number' ? info.height : null,
    filesizeApprox,
    filesizeLabel: formatBytes(filesizeApprox) ?? null,
    ext: info.ext || null,
  };
}

async function assertSafeMetadataUrls(info: YtDlpInfo): Promise<void> {
  const candidates = [info.webpage_url, info.original_url].filter(
    (value): value is string => typeof value === 'string' && /^https?:\/\//i.test(value),
  );

  for (const candidate of candidates) {
    await assertSafeUrl(candidate);
  }
}

function ytDlpBaseArgs(): string[] {
  return [
    '--no-playlist',
    '--no-warnings',
    '--no-progress',
    '--socket-timeout',
    '20',
    '--retries',
    '2',
    '--js-runtimes',
    'node',
  ];
}

export async function dumpMetadata(url: string, signal?: AbortSignal): Promise<YtDlpInfo> {
  const result = await runCommand(
    config.ytDlpPath,
    [...ytDlpBaseArgs(), '--dump-single-json', '--skip-download', url],
    { timeoutMs: config.extractTimeoutMs, signal },
  );

  if (result.code !== 0) {
    throw mapExtractorError(`${result.stderr}\n${result.stdout}`);
  }

  try {
    const info = JSON.parse(result.stdout) as YtDlpInfo;
    await assertSafeMetadataUrls(info);
    return info;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('Void could not read metadata for this video.', 502, 'bad_metadata');
  }
}

async function enrichMetadata(
  metadata: VideoMetadata,
  url: string,
  signal?: AbortSignal,
): Promise<VideoMetadata> {
  if (metadata.duration && metadata.width && metadata.height && metadata.filesizeApprox) {
    return metadata;
  }

  const probe = await probeRemoteMedia(url, signal);
  if (!probe) return metadata;

  const duration = metadata.duration ?? probe.duration;
  if (duration !== null && duration > config.maxDurationSeconds) {
    throw new AppError(
      `This video is longer than the ${Math.round(config.maxDurationSeconds / 60)} minute limit.`,
      413,
      'too_long',
    );
  }

  const filesizeApprox = metadata.filesizeApprox ?? probe.size;
  const thumbnail = metadata.thumbnail ?? (await captureThumbnailDataUrl(url, signal));
  return {
    ...metadata,
    thumbnail,
    duration,
    durationLabel: formatDuration(duration) ?? null,
    width: metadata.width ?? probe.width,
    height: metadata.height ?? probe.height,
    filesizeApprox,
    filesizeLabel: formatBytes(filesizeApprox) ?? null,
  };
}

export async function extractMetadata(url: string, signal?: AbortSignal): Promise<VideoMetadata> {
  const safe = await assertSafeUrl(url);
  const info = await dumpMetadata(safe.href, signal);
  const metadata = mapYtDlpInfo(info, safe.href);
  return enrichMetadata(metadata, safe.href, signal);
}

export function downloadFormatArgs(mode: DownloadMode): string[] {
  if (mode === 'original') {
    return ['-f', 'bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b', '--merge-output-format', 'mp4'];
  }
  return ['-f', WATERMARK_FREE_FORMAT, '--merge-output-format', 'mp4'];
}

export async function downloadSource(
  url: string,
  outputTemplate: string,
  mode: DownloadMode,
  signal?: AbortSignal,
): Promise<void> {
  const maxFilesize = `${Math.floor(config.maxFilesizeBytes / (1024 * 1024))}M`;
  const result = await runCommand(
    config.ytDlpPath,
    [
      ...ytDlpBaseArgs(),
      ...downloadFormatArgs(mode),
      '--max-filesize',
      maxFilesize,
      '--match-filter',
      `duration <=? ${config.maxDurationSeconds} & !is_live`,
      '-o',
      outputTemplate,
      url,
    ],
    { timeoutMs: config.downloadTimeoutMs, signal },
  );

  if (result.code !== 0) {
    throw mapExtractorError(`${result.stderr}\n${result.stdout}`);
  }
}
