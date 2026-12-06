# In-session emoji reactions

## Intent

The user wants reaction emoji in the meeting footer that any participant can send during a call. Incoming reactions surface briefly on screen and then disappear.

## Behavior

- A smile button sits in the control pill between share and chat (the gear from the audio-settings decision stays after chat). The button matches the existing pill buttons: 44px target, Lucide icon, Russian accessible label ("Реакции") and tooltip, visible keyboard focus, `aria-expanded` when the picker is open.
- Clicking the button opens a small popover above it with a grid of eight fixed emoji: 👍 👎 ❤️ 😂 😮 😢 🎉 👏. Picking an emoji sends the reaction and closes the popover. Escape or an outside click also closes it.
- Sending is throttled client-side to roughly one reaction per second; further picks inside the window are ignored silently.
- Reactions travel over the LiveKit data channel with `topic: 'reactions'` and `lossy: true`. The payload is JSON `{ emoji: string }`; the receiver validates the emoji against the fixed set and drops anything else, including oversized payloads.
- Remote reactions arrive through `RoomEvent.DataReceived`; the sender is taken from the event's participant, not the payload.
- The sender's own reaction is displayed immediately at send time, without waiting for any echo (publishData does not loop back to the sender).
- Reactions float up from above the control capsule, drift upward and fade out within about 3 seconds. `prefers-reduced-motion` keeps only a brief fade in place. Reactions are session-only: nothing is stored, and a reload starts with none.

## Approach

- `frontend/src/shared/lib/reaction-transport.ts`: topic constant, `encodeReaction` / `decodeReaction` (JSON + fixed-set validation, returns `null` on invalid input). Pure and unit-tested, mirroring the `chat-attachment-transport` precedent.
- `frontend/src/pages/MeetingPage/ui/use-reactions.ts`: a hook using `useRoomContext`, subscribing to `RoomEvent.DataReceived` filtered by topic, exposing `{ reactions, sendReaction }`. Send publishes lossy data and appends the local reaction optimistically. Subscribes while the room is mounted; unsubscribes on unmount.
- `frontend/src/pages/MeetingPage/ui/ReactionPicker.tsx`: the popover. `frontend/src/pages/MeetingPage/ui/ReactionLayer.tsx`: the floating display, rendered above the control capsule in `RoomBody`. Button wiring lives in `ControlCapsule.tsx`.
- Animation: CSS keyframes in `meeting-room.css`; entries carry a unique key so repeated emoji from several people appear separately.

## Constraints

No backend, API, dependency, or LiveKit connection changes (the token already grants `canPublishData`). No change to `useChat`, the chat panel, speaker selection, or pinning. This is a small extension requested by the user; implementation details above are orchestrator decisions within that scope.
