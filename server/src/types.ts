export type DownloadMode = 'compact' | 'original';

export interface VideoMetadata {
  id: string;
  title: string;
  thumbnail: string | null;
  duration: number | null;
  durationLabel: string | null;
  source: string;
  uploader: string | null;
  originalUrl: string;
  width: number | null;
  height: number | null;
  filesizeApprox: number | null;
  filesizeLabel: string | null;
  ext: string | null;
}

export interface HealthStatus {
  ok: boolean;
  status: 'ok' | 'degraded';
  ytDlp: boolean;
  ffmpeg: boolean;
  ffprobe: boolean;
}
