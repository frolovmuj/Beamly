# Meeting room design

Date: 2026-11-14. Slice: [05-meeting-room.md](05-meeting-room.md).

> **Superseded in part (2026-11-30).** The background, tile chrome, capsule
> placement and chat styling below are superseded by the "Beamly — Call"
> redesign ([.cursor/plans/2026-11-30-meeting-room-redesign.md](../../.cursor/plans/2026-11-30-meeting-room-redesign.md),
> `docs/specs/05-meeting-room.md` redesign section, `docs/decisions.md`
> 2026-11-30). `LiquidMetalBackground`/`LiquidMetalRenderer` are removed; the
> stage uses `StageDotGrid` (Paper `DotGrid`); controls sit below the stage;
> chat is a 344px dark card/drawer; side participants are a separate column.
> **The speaker-selection rules (`selectMainSpeaker`, priorities, 1.2s wait,
> side list, share handling) still apply unchanged.**

The connected room is one full-screen stage. The active content takes the large area. Everyone else's camera card sits in a column on the right. There is no layout switch.

## What this slice includes

- A live LiveKit room after `POST /api/meetings/:id/token` succeeds.
- One large tile and a right-hand column of the other camera cards.
- A liquid-metal background and liquid-glass tiles and controls.
- Copy link, microphone, camera, device menus, screen share, a chat button, and leave.
- Vitest coverage for the pure tile-selection function.

## What stays unchanged

The guest name form, the loading state, and the not-found, full, and generic failure cards stay as they are, under the site header. The home page and its burgundy aurora stay as they are. Chat messages, host mute, and host remove are later slices. The chat control is only drawn here.

## Screen

`MeetingPage` keeps the gate. On a successful token it mounts the room and passes `token` and `livekitUrl`. While the room is mounted it sets a MobX flag the site header observes, and the header renders nothing. Leaving or a fatal disconnect clears the flag.

The room is one fixed full-viewport layer. Inside it, top to bottom:

1. **Background.** A WebGL canvas behind the tiles. It does not receive pointer events.
2. **Stage.** The large tile, and a narrow scrolling column on its right when the side list is not empty.
3. **Tile.** Camera video, a screen share, or a camera-off glass card.
4. **Capsule.** The controls, centered along the bottom.
5. **`selectMainSpeaker`.** A pure function. The stage renders its result and does not use LiveKit's grid.

## Background

A small fragment shader draws the background. No new graphics library, and not the home-page aurora: that renderer is a soft burgundy field and cannot make these folds.

The picture is a dark metal sheet. Broad folds drift over about half a minute. Ridges carry a silver highlight and a faint iridescent edge. `prefers-reduced-motion` draws one still frame and does not loop. A hidden tab pauses the loop. If WebGL is missing or the context is lost, the background is a static silver gradient. Tiles and the capsule still work.

## Tiles and the capsule

A camera tile is the video, cropped to fill rounded corners (`object-fit: cover`). Glass on that tile is a light border and a thin top highlight. A screen-share tile fits the whole frame inside the same rounded shape (`object-fit: contain`). A camera-off tile is frosted glass: blurred background, translucent fill, light border, top highlight, and a person glyph. The metal shows through the frost and through the gaps between tiles.

Every tile has a small glass name chip at the bottom left. The name is the LiveKit participant name. When that participant's microphone is off, the chip also shows a muted-microphone mark.

The right column is narrow. Its cards use the same shapes at a smaller size. The column scrolls when the cards do not fit.

The capsule is a separate glass pill: blur, light border, top highlight. Icon buttons, in order: copy link, microphone, microphone chevron, camera, camera chevron, screen share, chat, leave. Leave is a red round button at the end of the pill. Each chevron opens `MediaDeviceMenu` restyled as the same glass. The menu is not the default light LiveKit menu.

There is no room title, timer, participant count, or back button.

## Who is in the center

`selectMainSpeaker` owns this choice. Its inputs are the participants (identity, `joinedAt`, camera on or off), the active screen shares (identity and the client time that share was first seen), the current loudest identity or none, the time now, and the previous camera state. LiveKit's first active speaker is the loudest identity. The function returns the main tile, the side identities, and the next camera state.

Priority, from first to last:

1. **Screen share.** The newest share is the main tile immediately, including while someone is speaking. The client time a share was first seen is its age. An older share does not get its own card. A tie on that time uses the identity, in ascending order, so the choice is stable.
2. **Voice.** With no share, the loudest person becomes the center after being continuously loudest for 1.2 seconds. This happens even when their camera is off and someone else's camera is on. A camera-off speaker is shown as their glass card. If the loudest identity changes before 1.2 seconds, the wait starts over and the current center stays. Silence, or a loudest identity that is already the center, clears the pending wait.
3. **Camera on.** Used only when the center seat is empty: nobody has taken it yet, or the person in it has left. Among people with a camera on, the earliest `joinedAt` wins, then identity.
4. **Anyone else.** The seat is empty, nobody is speaking, and every camera is off. The earliest `joinedAt` wins, then identity.

Silence does not clear the current center. A quiet person stays there even if another person has a camera on. Nobody in the room yet: the function returns no main tile and an empty side list, and the stage shows the background and the capsule.

The camera state keeps updating while a share is on the main tile. When the share stops, the main tile becomes that camera result on the same update, so a person who has already held the loudest spot for 1.2 seconds during the share does not wait again.

An empty seat is filled immediately. The 1.2 second wait only blocks replacing a person who is still present.

The side column is camera cards, in `joinedAt` order, then identity. When the main tile is a camera, the column is everyone except that person. When the main tile is a share, the column includes the sharer's camera card. One person and no share: there is no column, and their camera fills the stage. One person who is sharing: the share fills the stage and their camera card is the column.

`joinedAt` comes from the LiveKit participant. A missing value falls back to the time this client first saw them.

## Controls

The capsule affects the local participant.

- **Copy link** writes this meeting's URL to the clipboard and calls Sonner's `toast` with «Ссылка скопирована». The button label does not change. A failed write calls `toast` with «Не удалось скопировать ссылку». Sonner is already a dependency. The app root mounts `<Toaster />` above the room layer. Nothing in the app calls Sonner today.
- **Microphone and camera** toggle local capture. On connect the room requests both. A denied permission leaves that device off and leaves the room up. The button shows the off state.
- **Chevrons** choose the microphone or camera through the glass `MediaDeviceMenu`. The choice replaces the active device.
- **Screen share** starts and stops from the same button. Stopping from the browser's own control turns the button off too.
- **Chat** is visible. In this slice a click does nothing. The panel is slice 06.
- **Leave** disconnects LiveKit, clears the header flag, and navigates to `/`.

A short connection drop uses LiveKit's own reconnect. The room sets a flag before an intentional leave. Any other fatal disconnect, including a failed first connect and an expired meeting, unmounts the room. `MeetingPage` then shows the existing «Не удалось войти» card with retry and the link home. Retry requests a new token. There is no error screen on top of the metal background.

## Tests

Vitest is a new frontend dev dependency because this slice needs a runner for the pure function. The cases:

- A share takes the center immediately while someone is already speaking.
- Of several shares, the newest is the center. Older shares are absent from the card list.
- When the share ends, the center follows the camera state on that update.
- With nobody speaking and nobody sharing, the earliest person with a camera on is the center. With no cameras, the earliest person is the center.
- A speaker with the camera off takes the center after 1.2 seconds of being loudest, while another person's camera is on.
- A loudest identity that changes before 1.2 seconds restarts the wait, and the previous center stays.
- Silence leaves the current center in place. A different loudest person after that silence waits a fresh 1.2 seconds.
- When the center person leaves, the seat goes to the speaker, otherwise to the earliest person with a camera on, otherwise to the earliest person remaining.
- The side list is the other cameras in join order. During a share it includes the sharer. A single person who is not sharing produces an empty side list. A single person who is sharing produces a side list of their camera.

Two desktop browsers still cover the manual check: people see each other, the center follows speech without flicker, a share takes the center, device selection works, the copy toast appears, and leave returns home. The shader, glass, and toast are part of that manual check.

## Pieces

| Piece | Role |
| --- | --- |
| `MeetingPage` | Gate, token, pre-join cards, mounts the room |
| `MeetingRoom` | Connect, fatal disconnect, leave, header flag |
| `LiquidMetalBackground` | Shader, still frame, or gradient |
| `RoomStage` | Place the main tile and the side column |
| `ParticipantTile` | Video, contained share, or glass card |
| `ControlCapsule` | The pill and its menus |
| `selectMainSpeaker` | `frontend/src/shared/lib/select-main-speaker.ts` |

The room components live under `frontend/src/pages/MeetingPage/`. `LiquidMetalRenderer` lives next to `AuroraRenderer`. The header flag lives where `Header` can read it. `<Toaster />` is mounted from `frontend/app/root.tsx`.
