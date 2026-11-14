import { useEffect, useRef } from 'react';

import { startLiquidMetal } from '@shared/lib/LiquidMetalRenderer';

export function LiquidMetalBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    return startLiquidMetal(canvas) ?? undefined;
  }, []);

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,#c5ccd6_0%,#6d7580_28%,#1a1d22_62%,#07080a_100%)]"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}