
import React from 'react';

interface LoadingLineProps {
  active: boolean;
}

export const LoadingLine: React.FC<LoadingLineProps> = ({ active }) => {
  if (!active) return null;
  return (
    <div className="fixed top-0 left-0 w-full h-0.5 z-50 overflow-hidden bg-black">
      <div className="shimmer-line h-full w-1/2" />
    </div>
  );
};
