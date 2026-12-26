import { X } from 'lucide-react';

interface UrlFieldProps {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onPasteUrl: (value: string) => void;
  onClear: () => void;
}

export function UrlField({ value, disabled, onChange, onSubmit, onPasteUrl, onClear }: UrlFieldProps) {
  return (
    <form
      className="w-full"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <label htmlFor="void-url" className="mb-2 block text-sm text-zinc-400">
        Link
      </label>
      <div className="flex items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-950 px-3 py-2 focus-within:border-white">
        <input
          id="void-url"
          type="text"
          inputMode="url"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Paste a video link"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          onPaste={(event) => {
            const text = event.clipboardData.getData('text');
            if (text.trim()) {
              event.preventDefault();
              onPasteUrl(text);
            }
          }}
          className="min-w-0 flex-1 bg-transparent px-2 py-2 text-base text-white outline-none placeholder:text-zinc-600"
        />
        {value ? (
          <button
            type="button"
            onClick={onClear}
            disabled={disabled}
            aria-label="Clear"
            className="rounded-full p-2 text-zinc-400 transition active:scale-95 active:bg-zinc-800 disabled:opacity-40"
          >
            <X size={18} />
          </button>
        ) : null}
        <button
          type="submit"
          disabled={disabled || value.trim().length < 8}
          className="rounded-xl bg-white px-3 py-2 text-sm font-medium text-black transition active:scale-95 active:bg-zinc-200 disabled:opacity-40 disabled:active:scale-100"
        >
          Get
        </button>
      </div>
    </form>
  );
}
