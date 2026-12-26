import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { extractFirstUrl, extractVideo, downloadHref, ApiError } from './api';
import { LoadingLine } from './components/LoadingLine';
import { PasteFallback } from './components/PasteFallback';
import { PreviewCard } from './components/PreviewCard';
import { VoidOrb } from './components/VoidOrb';
import { isAppleMobile, triggerBrowserDownload } from './save';
import type { DownloadMode, VideoMetadata } from './types';

function friendlyError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof DOMException && error.name === 'AbortError') return '';
  if (error instanceof Error && error.name === 'TimeoutError') {
    return 'The video source took too long to respond. Try again.';
  }
  return 'Void could not extract a video from this link.';
}

function clipboardSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';
}

export default function App() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [mode, setMode] = useState<DownloadMode>('compact');
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const cancelActive = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const processUrl = useCallback(
    async (raw: string) => {
      const nextUrl = extractFirstUrl(raw);
      if (!nextUrl) {
        cancelActive();
        setFallbackOpen(false);
        setLoading(false);
        setMetadata(null);
        setError(raw.trim() ? 'No link found' : 'Clipboard empty');
        return;
      }

      cancelActive();
      const controller = new AbortController();
      abortRef.current = controller;
      const requestId = ++requestIdRef.current;

      setFallbackOpen(false);
      setUrl(nextUrl);
      setLoading(true);
      setError(null);
      setMetadata(null);

      try {
        const result = await extractVideo(nextUrl, controller.signal);
        if (requestId !== requestIdRef.current) return;
        setMetadata(result);
      } catch (err) {
        if (requestId !== requestIdRef.current) return;
        if (controller.signal.aborted) return;
        const message = friendlyError(err);
        if (message) setError(message);
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [cancelActive],
  );

  const handleOrbTap = useCallback(async () => {
    if (saving) return;

    if (!clipboardSupported()) {
      setFallbackOpen(true);
      return;
    }

    try {
      const text = await navigator.clipboard.readText();
      await processUrl(text);
    } catch {
      setFallbackOpen(true);
    }
  }, [processUrl, saving]);

  const handleSave = useCallback(async () => {
    if (!metadata) return;
    setSaving(true);
    setError(null);

    const href = downloadHref(url, mode);
    const filename = `${metadata.title.replace(/[<>:"/\\|?*]/g, ' ').trim() || 'void-video'}.mp4`;

    try {
      if (isAppleMobile()) {
        window.location.assign(href);
      } else {
        triggerBrowserDownload(href, filename);
      }
    } catch {
      setError('The download could not be started. Try Save again.');
    } finally {
      window.setTimeout(() => setSaving(false), 800);
    }
  }, [metadata, mode, url]);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      const text = event.clipboardData?.getData('text') ?? '';
      if (!text.trim()) return;
      event.preventDefault();
      void processUrl(text);
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [processUrl]);

  useEffect(() => () => cancelActive(), [cancelActive]);

  const cue = loading ? 'Reading' : metadata ? 'Again' : 'Paste';

  return (
    <div className="min-h-dvh bg-black text-white">
      <LoadingLine active={loading || saving} />

      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
        <header className="flex items-center gap-3">
          <img src="/icon.svg" alt="" className="h-10 w-10 rounded-full" />
          <div>
            <h1 className="text-left text-2xl font-semibold tracking-tight">Void</h1>
            <p className="text-left text-sm text-zinc-400">Save videos</p>
          </div>
        </header>

        <main
          className={`flex flex-1 flex-col ${
            metadata || error ? 'justify-start pt-8' : 'items-center justify-center'
          }`}
        >
          <section className="flex flex-col items-center">
            <VoidOrb
              onTap={() => void handleOrbTap()}
              disabled={saving}
              busy={loading}
              compact={Boolean(metadata)}
            />
            <p className="mt-4 text-center text-sm text-zinc-400">{cue}</p>
          </section>

          {error ? (
            <section className="mt-8 w-full">
              <div className="flex items-start gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-left text-sm text-zinc-200">
                <AlertCircle size={18} className="mt-0.5 shrink-0 text-white" />
                <p className="break-words">{error}</p>
              </div>
            </section>
          ) : null}

          {metadata ? (
            <section className="mt-8 w-full">
              <PreviewCard
                metadata={metadata}
                mode={mode}
                saving={saving}
                onModeChange={setMode}
                onSave={() => void handleSave()}
              />
            </section>
          ) : null}
        </main>
      </div>

      <PasteFallback
        open={fallbackOpen}
        onClose={() => setFallbackOpen(false)}
        onSubmit={(value) => void processUrl(value)}
      />
    </div>
  );
}
