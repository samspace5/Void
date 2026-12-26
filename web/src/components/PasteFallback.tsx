import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface PasteFallbackProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (value: string) => void;
}

export function PasteFallback({ open, onClose, onSubmit }: PasteFallbackProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/80 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-8 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="paste-fallback-title"
        className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="paste-fallback-title" className="text-left text-base font-medium text-white">
            Paste link
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-zinc-400 transition active:scale-95 active:bg-zinc-800"
          >
            <X size={18} />
          </button>
        </div>
        <p className="mt-2 text-left text-sm text-zinc-400">
          Clipboard access is blocked. Paste the copied link here.
        </p>
        <input
          ref={inputRef}
          type="text"
          inputMode="url"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Paste link"
          className="mt-4 w-full rounded-xl border border-zinc-800 bg-black px-3 py-3 text-left text-base text-white outline-none placeholder:text-zinc-600 focus:border-white"
          onPaste={(event) => {
            const text = event.clipboardData.getData('text');
            if (!text.trim()) return;
            event.preventDefault();
            onSubmit(text);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              onSubmit(event.currentTarget.value);
            }
          }}
        />
      </div>
    </div>
  );
}
