import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { extractFirstUrl, extractVideo, downloadHref, ApiError } from './api';
import { LoadingLine } from './components/LoadingLine';
import { PreviewCard } from './components/PreviewCard';
import { UrlField } from './components/UrlField';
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

export default function App() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [mode, setMode] = useState<DownloadMode>('compact');
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const cancelActive = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const resetPreview = useCallback(() => {
    setMetadata(null);
    setError(null);
  }, []);

  const processUrl = useCallback(
    async (raw: string) => {
      const nextUrl = extractFirstUrl(raw) || raw.trim();
      if (!nextUrl) {
        cancelActive();
        setLoading(false);
        resetPreview();
        return;
      }

      cancelActive();
      const controller = new AbortController();
      abortRef.current = controller;
      const requestId = ++requestIdRef.current;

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
    [cancelActive, resetPreview],
  );

  const handlePaste = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      const pasted = extractFirstUrl(text) || text.trim();
      if (!pasted) {
        setError('Copy a video link, then tap Paste.');
        return;
      }
      await processUrl(pasted);
    } catch {
      setError('Clipboard access was blocked. Paste the link into the field instead.');
    }
  }, [processUrl]);

  const handleClear = useCallback(() => {
    cancelActive();
    setUrl('');
    setLoading(false);
    setSaving(false);
    resetPreview();
  }, [cancelActive, resetPreview]);

  const handleSave = useCallback(async () => {
    if (!metadata) return;
    setSaving(true);
    setError(null);

    const href = downloadHref(url, mode);
    const filename = `${metadata.title.replace(/[<>:"/\\|?*]/g, ' ').trim() || 'void-video'}.mp4`;

    try {
      if (isAppleMobile()) {
        // iOS ignores the download attribute for many attachment responses.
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

  useEffect(() => () => cancelActive(), [cancelActive]);

  return (
    <div className="min-h-dvh bg-black text-white">
      <LoadingLine active={loading || saving} />

      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt="" className="h-10 w-10 rounded-full" />
            <div>
              <h1 className="text-left text-2xl font-semibold tracking-tight">Void</h1>
              <p className="text-left text-sm text-zinc-400">Save videos</p>
            </div>
          </div>
          {metadata ? (
            <button
              type="button"
              onClick={() => void handlePaste()}
              disabled={saving}
              className="rounded-xl border border-zinc-800 px-3 py-2 text-sm text-white transition active:scale-95 active:bg-zinc-900 disabled:opacity-40"
            >
              Paste
            </button>
          ) : null}
        </header>

        <main className={`flex flex-1 flex-col ${metadata ? 'mt-6' : 'mt-10'}`}>
          {metadata ? null : (
            <section>
              <div className="flex justify-start">
                <VoidOrb onPaste={() => void handlePaste()} disabled={saving} busy={loading} />
              </div>
              <p className="mt-4 text-left text-sm text-zinc-400">
                Copy a link, then tap Paste. Or enter it below.
              </p>
            </section>
          )}

          <section className={metadata ? 'mt-0' : 'mt-8'}>
            <UrlField
              value={url}
              disabled={saving}
              onChange={(value) => {
                setUrl(value);
                if (!value.trim()) handleClear();
              }}
              onSubmit={() => void processUrl(url)}
              onPasteUrl={(text) => void processUrl(text)}
              onClear={handleClear}
            />
          </section>

          {error ? (
            <section className="mt-8">
              <div className="flex items-start gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-left text-sm text-zinc-200">
                <AlertCircle size={18} className="mt-0.5 shrink-0 text-white" />
                <p className="break-words">{error}</p>
              </div>
            </section>
          ) : null}

          {metadata ? (
            <section className="mt-8">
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
    </div>
  );
}
