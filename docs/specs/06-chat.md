# 06. Chat

Status: done. One commit. Depends on [05](05-meeting-room.md). Do not start [07](07-moderation-backend.md) until this passes typecheck and lint, and the manual check below is done.

Plan: [.cursor/plans/iteration-1-livekit.md](../../.cursor/plans/iteration-1-livekit.md).

## Review

Stop when this spec is ready. Do not commit it, and do not start the next spec, until the user has reviewed it and explicitly approved moving on.

## Work

- A panel built on `useChat` from `@livekit/components-react`, opened from the bottom bar. Messages exist only for the LiveKit session. Do not write them to Postgres.
- After the LiveKit room empties and the same link opens a new session, the history is empty.

## Attachments (2026-11-26)

Status: implemented; automated checks passed; live two-browser verification confirmed by the user on 2026-11-30.

Plan: [.cursor/plans/2026-11-26-chat-attachments.md](../../.cursor/plans/2026-11-26-chat-attachments.md).

- Send one JPG/JPEG or PDF per message, up to 10 MiB (10,485,760 bytes). Text is optional.
- Use the installed `useChat` attachment transport. Keep files in connection-local memory, without database, browser storage, or server uploads.
- Only participants present at send time receive attachments. Closing the panel retains them; leaving the call drops the in-app history. Downloaded copies remain on the recipient's device.
- A paperclip opens the file picker. Show filename and size before sending, with an action to remove the selection.
- Validate extension, MIME when present, header bytes, and size before sending or rendering a received attachment. Normalize missing MIME after validation. Header checks identify formats; they do not establish complete file validity.
- Show JPEG previews and downloadable PDF cards with filename and size. Do not embed a PDF viewer.
- Show a sending state and disable changes while sending. Preserve text and the selected file on failure; clear only after success.

### Attachment verification

- Unit tests cover supported formats, missing or inconsistent MIME/header, empty files, and the exact size boundary.
- Two desktop browsers exchange each format with and without text, preview images, and download files.
- Confirm rejected files, send state, failed-send draft retention, and file selection replacement/removal.
- Confirm receipt while the panel is closed, and no attachment replay after late join or rejoin.
- Check object URL cleanup on replacement and leave. Report live checks separately from automated checks.

## Done

Two participants exchange messages in an open room and do not see those messages in a new session on the same link.
