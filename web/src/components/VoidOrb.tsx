interface VoidOrbProps {
  onTap: () => void;
  disabled: boolean;
  busy: boolean;
  compact?: boolean;
}

export function VoidOrb({ onTap, disabled, busy, compact = false }: VoidOrbProps) {
  const size = compact ? 'h-24 w-24' : 'h-44 w-44 sm:h-52 sm:w-52';

  return (
    <button
      type="button"
      onClick={onTap}
      disabled={disabled}
      aria-label={busy ? 'Reading link' : 'Tap to paste'}
      className={`void-orb group relative flex ${size} items-center justify-center rounded-full bg-black text-white transition duration-200 hover:scale-[1.02] active:scale-95 disabled:opacity-50 disabled:hover:scale-100 disabled:active:scale-100 ${
        busy ? 'void-orb-busy' : ''
      }`}
    >
      <span className="void-orb-ring absolute inset-0 rounded-full border border-white" />
      <span className="absolute inset-[10%] rounded-full border border-white/25" />
      <span className="absolute inset-[28%] rounded-full bg-black shadow-[inset_0_0_28px_rgba(255,255,255,0.14)]" />
      <span className="absolute inset-[42%] rounded-full bg-black" />
    </button>
  );
}
