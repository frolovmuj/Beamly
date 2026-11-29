import { type FC, useEffect, useState } from 'react';

import { GodRays } from '@paper-design/shaders-react';
import { cn } from 'cn';

const BACKGROUND_COLOR = '#07080f';
const RAY_COLORS = ['#3b2fd6', '#8b5cf6', '#3898ff', '#c4b5fd', '#226edc'];
const BLOOM_COLOR = '#a78bfa';

const RAYS_MASK =
  'radial-gradient(125% 108% at 50% 4%, #000 20%, rgba(0,0,0,.72) 55%, transparent 94%)';

const OVERLAY_BACKGROUND = [
  'radial-gradient(ellipse 36% 28% at 50% 49%, rgba(6,7,14,.66), rgba(6,7,14,0) 100%)',
  'linear-gradient(to bottom, rgba(7,8,15,0) 52%, rgba(7,8,15,.88) 100%)',
  'radial-gradient(ellipse 100% 100% at 50% 30%, rgba(7,8,15,0) 55%, rgba(7,8,15,.7) 100%)',
].join(',');

const FALLBACK_BACKGROUND = [
  `radial-gradient(55% 38% at 50% 4%, rgba(167,139,250,.35), rgba(167,139,250,0) 72%)`,
  BACKGROUND_COLOR,
].join(',');

type GodRaysBackgroundProps = {
  className?: string;
};

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      setReduced(query.matches);
    };

    update();
    query.addEventListener('change', update);
    return () => {
      query.removeEventListener('change', update);
    };
  }, []);

  return reduced;
}

function useWebglSupported(): boolean {
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    try {
      const canvas = document.createElement('canvas');
      const gl =
        canvas.getContext('webgl2') ?? canvas.getContext('webgl');
      setSupported(Boolean(gl));
    } catch {
      setSupported(false);
    }
  }, []);

  return supported;
}

export const GodRaysBackground: FC<GodRaysBackgroundProps> = ({ className }) => {
  const reducedMotion = usePrefersReducedMotion();
  const webglSupported = useWebglSupported();

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden',
        className,
      )}
    >
      <div
        className="absolute inset-0"
        style={{ backgroundColor: BACKGROUND_COLOR }}
      />

      <div
        className="absolute inset-[-4%] isolate"
        style={{
          filter: 'blur(3px)',
          maskImage: RAYS_MASK,
          WebkitMaskImage: RAYS_MASK,
        }}
      >
        {webglSupported ? (
          <GodRays
            width="100%"
            height="100%"
            fit="cover"
            colorBack={BACKGROUND_COLOR}
            colors={RAY_COLORS}
            colorBloom={BLOOM_COLOR}
            bloom={0.4}
            intensity={0.8}
            density={0.3}
            spotty={0.3}
            midSize={0.2}
            midIntensity={0.4}
            speed={reducedMotion ? 0 : 0.75}
            offsetY={-0.55}
          />
        ) : (
          <div
            className="absolute inset-0"
            style={{ background: FALLBACK_BACKGROUND }}
          />
        )}
      </div>

      <div
        className="absolute inset-0"
        style={{ background: OVERLAY_BACKGROUND }}
      />
    </div>
  );
};
