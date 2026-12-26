import { Download, LoaderCircle } from 'lucide-react';
import type { DownloadMode, VideoMetadata } from '../types';

interface PreviewCardProps {
  metadata: VideoMetadata;
  mode: DownloadMode;
  saving: boolean;
  onModeChange: (mode: DownloadMode) => void;
  onSave: () => void;
}

export function PreviewCard({ metadata, mode, saving, onModeChange, onSave }: PreviewCardProps) {
  const details = [
    metadata.source,
    metadata.durationLabel,
    metadata.filesizeLabel,
    metadata.height ? `${metadata.height}p` : null,
  ].filter(Boolean);

  return (
    <article className="w-full rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
      <div className="overflow-hidden rounded-xl bg-zinc-900">
        {metadata.thumbnail ? (
          <img
            src={metadata.thumbnail}
            alt={metadata.title}
            className="aspect-video w-full object-cover"
          />
        ) : (
          <div className="flex aspect-video w-full items-center justify-center text-sm text-zinc-500">
            No preview
          </div>
        )}
      </div>

      <h2 className="mt-4 break-words text-left text-lg font-semibold leading-snug text-white">
        {metadata.title}
      </h2>

      {metadata.uploader ? (
        <p className="mt-1 break-words text-left text-sm text-zinc-400">{metadata.uploader}</p>
      ) : null}

      <p className="mt-2 text-left text-sm text-zinc-400">{details.join(' · ')}</p>

      <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label="Quality">
        <button
          type="button"
          onClick={() => onModeChange('compact')}
          className={`rounded-xl border px-3 py-2 text-sm transition active:scale-95 ${
            mode === 'compact'
              ? 'border-white bg-white text-black'
              : 'border-zinc-800 bg-black text-white active:bg-zinc-900'
          }`}
        >
          Compact
        </button>
        <button
          type="button"
          onClick={() => onModeChange('original')}
          className={`rounded-xl border px-3 py-2 text-sm transition active:scale-95 ${
            mode === 'original'
              ? 'border-white bg-white text-black'
              : 'border-zinc-800 bg-black text-white active:bg-zinc-900'
          }`}
        >
          HD
        </button>
      </div>

      <button
        type="button"
        onClick={onSave}
        disabled={saving}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-medium text-black transition active:scale-[0.98] active:bg-zinc-200 disabled:opacity-50 disabled:active:scale-100"
      >
        {saving ? <LoaderCircle size={18} className="animate-spin" /> : <Download size={18} />}
        {saving ? 'Saving' : 'Save'}
      </button>
    </article>
  );
}
