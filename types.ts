
export enum Platform {
  YOUTUBE = 'YouTube',
  INSTAGRAM = 'Instagram',
  TIKTOK = 'TikTok',
  THREADS = 'Threads',
  FACEBOOK = 'Facebook',
  UNKNOWN = 'Unknown'
}

export interface VideoMetadata {
  id: string;
  platform: Platform;
  title?: string;
  thumbnailUrl: string;
  duration?: string;
  downloadUrl: string;
}

export interface AppState {
  loading: boolean;
  error: string | null;
  metadata: VideoMetadata | null;
  lastUrl: string;
}
