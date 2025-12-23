
import { Platform } from '../types';

export interface CanonicalResult {
  platform: Platform;
  id: string;
}

export const extractCanonicalInfo = (url: string): CanonicalResult | null => {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;

    // YouTube
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      let id = '';
      if (host.includes('youtu.be')) {
        id = path.split('/')[1];
      } else if (path.includes('/shorts/')) {
        id = path.split('/shorts/')[1].split('/')[0];
      } else {
        id = parsed.searchParams.get('v') || '';
      }
      if (id) return { platform: Platform.YOUTUBE, id };
    }

    // Instagram & Threads
    if (host.includes('instagram.com') || host.includes('threads.net')) {
      const parts = path.split('/').filter(Boolean);
      const platform = host.includes('threads.net') ? Platform.THREADS : Platform.INSTAGRAM;
      // Patterns: /p/ID/, /reels/ID/, /reel/ID/
      const idx = parts.findIndex(p => ['p', 'reels', 'reel', 'post'].includes(p));
      if (idx !== -1 && parts[idx + 1]) {
        return { platform, id: parts[idx + 1] };
      }
    }

    // TikTok
    if (host.includes('tiktok.com')) {
      const parts = path.split('/').filter(Boolean);
      // Pattern: /@user/video/ID
      const videoIdx = parts.indexOf('video');
      if (videoIdx !== -1 && parts[videoIdx + 1]) {
        const id = parts[videoIdx + 1].split('?')[0];
        if (/^\d+$/.test(id)) return { platform: Platform.TIKTOK, id };
      }
    }

    // Facebook
    if (host.includes('facebook.com') || host.includes('fb.watch')) {
      const vParam = parsed.searchParams.get('v');
      if (vParam) return { platform: Platform.FACEBOOK, id: vParam };
      
      const parts = path.split('/').filter(Boolean);
      if (parts.includes('videos')) {
        const id = parts[parts.indexOf('videos') + 1];
        if (id) return { platform: Platform.FACEBOOK, id };
      }
    }

    return null;
  } catch (e) {
    return null;
  }
};
