interface LoadingLineProps {
  active: boolean;
}

export function LoadingLine({ active }: LoadingLineProps) {
  if (!active) return null;

  return (
    <div
      className="fixed top-0 left-0 z-50 h-0.5 w-full overflow-hidden bg-black"
      role="progressbar"
      aria-label="Working"
    >
      <div className="void-shimmer h-full w-1/2 bg-white" />
    </div>
  );
}
