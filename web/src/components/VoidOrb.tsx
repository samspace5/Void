interface VoidOrbProps {
  onPaste: () => void;
  disabled: boolean;
  busy: boolean;
}

export function VoidOrb({ onPaste, disabled, busy }: VoidOrbProps) {
  return (
    <button
      type="button"
      onClick={onPaste}
      disabled={disabled}
      aria-label="Paste link"
      className="group relative flex h-36 w-36 items-center justify-center rounded-full border border-white bg-black text-white transition active:scale-95 active:bg-zinc-900 disabled:opacity-40 disabled:active:scale-100"
    >
      <span className="absolute inset-3 rounded-full border border-white/20" />
      <span className="absolute inset-8 rounded-full bg-black shadow-[inset_0_0_24px_rgba(255,255,255,0.12)]" />
      <span className="relative text-sm font-medium tracking-wide">
        {busy ? 'Reading' : 'Paste'}
      </span>
    </button>
  );
}
