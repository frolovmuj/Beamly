import { useEffect, useReducer } from 'react';

import { formatCallDuration } from '@shared/lib/format-call-duration';

export function CallTimer({ startedAt }: { startedAt: number | null }) {
  const [, tick] = useReducer((value: number) => value + 1, 0);

  useEffect(() => {
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <time
      aria-live="off"
      className="pointer-events-none inline-flex h-8 select-none items-center justify-center whitespace-nowrap rounded-full border border-white/10 bg-[rgba(20,20,20,.9)] px-3.5 text-sm leading-none tracking-[.01em] text-white/70 tabular-nums"
    >
      {startedAt === null
        ? '00:00'
        : formatCallDuration(Math.max(0, Date.now() - startedAt))}
    </time>
  );
}
