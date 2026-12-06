import type { CSSProperties } from 'react';

import type { ReactionEntry } from './use-reactions';

// Deterministic horizontal drift so repeated emoji from several people
// do not stack into a single column.
const DRIFT_PATTERNS = ['-24px', '12px', '-6px', '20px', '-14px', '8px'];

export function ReactionLayer({ reactions }: { reactions: ReactionEntry[] }) {
  if (reactions.length === 0) return null;

  return (
    <div aria-hidden className="meeting-reaction-layer">
      {reactions.map((entry, index) => (
        <div
          key={entry.id}
          className="meeting-reaction-entry"
          style={
            {
              '--reaction-drift': DRIFT_PATTERNS[index % DRIFT_PATTERNS.length],
            } as CSSProperties
          }
        >
          <span className="meeting-reaction-emoji">{entry.emoji}</span>
          <span className="meeting-reaction-name">{entry.name}</span>
        </div>
      ))}
    </div>
  );
}
