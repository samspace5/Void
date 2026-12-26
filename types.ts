
export interface VideoMetadata {
  source: string;
  title: string;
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
