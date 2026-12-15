import { type RefObject, useEffect, useRef } from 'react';

import { useTranslation } from 'react-i18next';

import { REACTION_EMOJI } from '../lib/reaction-transport';

export function ReactionPicker({
  boundaryRef,
  onPick,
  onClose,
}: {
  boundaryRef: RefObject<HTMLElement | null>;
  onPick: (emoji: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const onPointerDown = (event: PointerEvent) => {
      const inside =
        event.target instanceof Node &&
        ((pickerRef.current && pickerRef.current.contains(event.target)) ||
          (boundaryRef.current && boundaryRef.current.contains(event.target)));
      if (!inside) onClose();
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [boundaryRef, onClose]);

  return (
    <div
      ref={pickerRef}
      role="dialog"
      aria-label={t('meeting.room.reactions')}
      className="absolute bottom-full left-1/2 z-50 mb-3 -translate-x-1/2 rounded-2xl border border-white/10 bg-[rgba(20,20,20,.95)] p-2 shadow-[0_12px_40px_rgba(0,0,0,.5)] backdrop-blur-xl"
    >
      {/* A shrink-to-fit grid can collapse its 1fr columns without a width. */}
      <div className="grid w-[204px] grid-cols-4 gap-1">
        {REACTION_EMOJI.map((emoji) => (
          <button
            key={emoji}
            type="button"
            aria-label={emoji}
            className="inline-flex size-11 items-center justify-center rounded-full border-0 bg-transparent text-xl hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e6e6e6]"
            onClick={() => onPick(emoji)}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
