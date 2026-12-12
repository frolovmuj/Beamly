import { useEffect, useState } from 'react';

import { Heatmap } from '@paper-design/shaders-react';

const DESKTOP_QUERY = '(min-width: 768px)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const ART_IMAGE = 'https://shaders.paper.design/images/logos/diamond.svg';

function useMediaQuery(query: string, initialValue = false) {
  const [matches, setMatches] = useState(initialValue);

  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);

  return matches;
}

function supportsWebGL2() {
  let context: WebGL2RenderingContext | null = null;
  try {
    context = document.createElement('canvas').getContext('webgl2');
    return Boolean(context);
  } catch {
    return false;
  } finally {
    context?.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

export function AuthArtwork(): React.JSX.Element | null {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const [webglAvailable, setWebglAvailable] = useState(false);
  const [imageChecked, setImageChecked] = useState(false);
  const [localImageUrl, setLocalImageUrl] = useState<string | null>(null);

  useEffect(() => {
    if (isDesktop) setWebglAvailable(supportsWebGL2());
  }, [isDesktop]);

  useEffect(() => {
    if (!isDesktop) return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    setImageChecked(false);
    setLocalImageUrl(null);

    void fetch(ART_IMAGE, { mode: 'cors', signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Artwork request failed: ${response.status}`);
        return response.blob();
      })
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        const image = new Image();
        image.onload = () => {
          if (!controller.signal.aborted && objectUrl) {
            setLocalImageUrl(objectUrl);
            setImageChecked(true);
          }
        };
        image.onerror = () => {
          if (!controller.signal.aborted) setImageChecked(true);
          if (objectUrl) URL.revokeObjectURL(objectUrl);
          objectUrl = null;
        };
        image.src = objectUrl;
      })
      .catch(() => {
        if (!controller.signal.aborted) setImageChecked(true);
      });

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isDesktop]);

  useEffect(() => {
    if (!isDesktop) {
      setImageChecked(false);
      setLocalImageUrl(null);
      setWebglAvailable(false);
    }
  }, [isDesktop]);

  if (!isDesktop) return null;

  return (
    <div className="auth-artwork" aria-hidden="true">
      {webglAvailable && localImageUrl && imageChecked ? (
        <div className="auth-artwork__shader">
          <Heatmap
            width={1280}
            height={720}
            maxPixelCount={3840 * 2160 * 2}
            image={localImageUrl}
            colors={['#a600ff6e', '#6200fff0', '#ffffff', '#33fff5', '#000000']}
            colorBack="#000000"
            contour={0.12}
            angle={168}
            noise={0}
            innerGlow={0.5}
            outerGlow={0.5}
            speed={reducedMotion ? 0 : 1}
            scale={0.75}
            rotation={44}
            offsetX={0}
          />
        </div>
      ) : (
        <div className="auth-artwork__fallback" />
      )}
    </div>
  );
}
