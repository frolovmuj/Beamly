import { DotGrid } from '@paper-design/shaders-react';

import { useWebglSupported } from '@shared/lib/use-webgl-supported';

const DOT_GRID_MASK =
  'radial-gradient(ellipse 55% 65% at 50% 50%, #000 0%, rgba(0,0,0,0) 100%)';

export function StageDotGrid() {
  const webglSupported = useWebglSupported();

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0"
      style={{ maskImage: DOT_GRID_MASK, WebkitMaskImage: DOT_GRID_MASK }}
    >
      {webglSupported ? (
        <DotGrid
          width="100%"
          height="100%"
          colorBack="rgba(0,0,0,0)"
          colorFill="rgba(255,255,255,0.3)"
          size={1}
          gapX={30}
          gapY={30}
          strokeWidth={0}
          sizeRange={0}
          opacityRange={0}
          shape="circle"
          className="absolute inset-0"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle, rgba(255,255,255,.3) 1px, rgba(255,255,255,0) 1.6px)',
            backgroundSize: '30px 30px',
            backgroundPosition: 'center',
          }}
        />
      )}
    </div>
  );
}
