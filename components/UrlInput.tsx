
import React, { useRef, useEffect } from 'react';

interface UrlInputProps {
  onUrlChange: (url: string) => void;
  disabled: boolean;
}

export const UrlInput: React.FC<UrlInputProps> = ({ onUrlChange, disabled }) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const url = e.target.value.trim();
    if (url) {
      onUrlChange(url);
    }
  };

  useEffect(() => {
    // Auto-focus on mount for faster mobile UX
    inputRef.current?.focus();
  }, []);

  return (
    <div className="w-full max-w-lg px-6">
      <input
        ref={inputRef}
        type="url"
        placeholder="Paste link here..."
        disabled={disabled}
        onChange={handleChange}
        className="w-full bg-zinc-900/50 border border-zinc-800 rounded-2xl px-6 py-4 text-lg focus:outline-none focus:border-blue-500/50 transition-all duration-300 placeholder-zinc-600 text-zinc-100"
        autoComplete="off"
        autoCorrect="off"
        spellCheck="false"
      />
    </div>
  );
};
