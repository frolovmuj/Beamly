# Pin a participant

## Intent

The user wants a control on the right of each participant tile that expands that tile and hides the other participant cards. Pressing the control again restores the ordinary room layout. The user explicitly confirmed that other cards should be hidden.

## Behavior

- Pinning is local to the viewer and lasts only for the current connected room.
- A persistent top-right expand/collapse button is available on camera tiles (including the local participant) and the main screen-share tile. Use Russian accessible labels and tooltips, visible keyboard focus, and `aria-pressed`.
- The selected tile fills the existing video stage. Both the desktop rail and mobile strip are hidden. The call controls, timer, and chat functionality remain available. No browser Fullscreen API is needed.
- While pinned, other speakers and new screen shares cannot replace the selected tile. Camera-off participants retain their avatar and name.
- Unpinning returns to the current automatic room selection. Its existing screen-share priority and 1.2-second speaker hold keep updating in the background.
- If a pinned participant leaves, or a pinned screen-share publication ends, release the pin immediately. A later rejoin or new share must not restore an old pin.
- Preserve camera mirroring, video fit, speaking border, audio renderer, and chat subscription lifecycle.

## Approach

Use a small local `MainTile` override in `RoomBody`, applied after `useSpeakerSelection`. Resolve the override against current participants and screen-share publications. Pass tile controls through `RoomStage` and `SideParticipants` into `ParticipantTile`.

Changing the automatic speaker algorithm would mix independent viewer intent into room-selection rules. Browser fullscreen would hide useful meeting controls. The local override fits the requested expansion inside the existing room.

## Constraints

No backend, API, dependencies, storage, or LiveKit connection changes. No change to automatic speaker rules. This is a small extension requested by the user; implementation details above are orchestrator decisions within that scope.
