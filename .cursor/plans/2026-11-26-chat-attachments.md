# Chat Attachments Implementation Plan

> **For agentic workers:** Use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Status:** Approved and implemented; automated and live browser verification complete.

**Goal:** Send JPG/JPEG images and PDF files in the existing meeting chat.

**Spec:** Extend `docs/specs/06-chat.md` with the approved attachment behavior before changing product code.

**Architecture:** Keep the existing continuously mounted `useChat` subscription. Its installed implementation accepts `send(text, { attachments: File[] })` and exposes `attachedFiles` on messages. Use that built-in attachment transport and keep all files in connection-local memory.

**Tech Stack:** Existing React 19, LiveKit components/client, Lucide icons, Sonner, Vitest. No new dependencies or backend changes.

## Behavior

Confirmed: preserve the current chat lifecycle. Only participants connected when a file is sent receive it. Closing the panel preserves received attachments; leaving the call drops the in-app history. No database, browser storage, server uploads, or history replay. Downloaded files remain on the recipient's device.

Proposed defaults for approval:

- One file per message, at most 10 MiB (10,485,760 bytes), labeled `10 МБ` in the interface.
- Accept `.jpg`, `.jpeg`, and `.pdf`, case-insensitively. Validate extension, MIME when present, and JPEG/PDF header bytes; normalize an absent MIME after successful validation. This identifies supported formats, not malware or complete file validity.
- Paperclip button `Прикрепить файл` opens a file picker. Show the selected filename, size, and `Убрать файл` before sending.
- A message can contain text, a file, or both. Empty text without a file remains unsendable.
- Render JPEG previews in chat with a download link. Render PDF as a filename/size card with a download link; no embedded PDF viewer.
- Disable changes to the outgoing message during send. Clear text and selected file only after success. Preserve them on failure and show `Не удалось отправить сообщение`.
- Reject invalid/empty/oversized files with a Russian explanation. Validate received attachments before rendering or offering download; unsupported received content shows an unavailable-attachment label.
- No transfer percentage in this slice: `useChat` exposes an overall sending state. Show `Отправка…` while pending.

## Approach

Use native `useChat` attachments, already present in the installed SDK. A separate byte-stream protocol would duplicate its message/file association and receiver handling. Server object storage would introduce retention and access semantics outside the confirmed connection-only behavior.

## Files

| File | Responsibility |
| --- | --- |
| `frontend/src/shared/lib/chat-attachment.ts` | Size/type/header validation, file size formatting, MIME normalization. |
| `frontend/src/shared/lib/chat-attachment.test.ts` | Boundary sizes, allowed formats, misleading extensions/MIME/header, empty files. |
| `frontend/src/shared/lib/chat-draft.ts` and its test | Preserve blank-text rejection; prepare a transport space for file-only messages. |
| `frontend/src/shared/lib/chat-attachment-transport.test.ts` | Real SDK packet-loopback regression for file-only and captioned attachments. |
| `frontend/src/pages/MeetingPage/ui/ChatAttachment.tsx` | Validated preview/download card; create and revoke object URLs. |
| `frontend/src/pages/MeetingPage/ui/ChatPanel.tsx` | Picker, selected-file draft, native attachment sending, received attachment rendering. |
| `docs/specs/06-chat.md` | Approved requirements and updated verification checklist. |
| `docs/decisions.md` | Native transport choice, accepted formats, connection-only lifetime and limits. |

## Review Focus

- A file-only message must reach a second participant through the installed SDK, with no placeholder text required.
- Whitespace without an attachment must remain unsendable.
- Selecting a replacement file or leaving the call must release preview URLs and ignore stale asynchronous validation results.
- Invalid incoming attachments must not become previews or download links.
- A failed send must preserve the outgoing draft; a closed panel must keep receiving attachments.

## Task 1: Attachment slice

- [x] Update spec 06 and decisions with the approved contract. Keep spec 07 pending and preserve all existing unrelated changes.
- [x] Write failing Vitest tests for validation: valid JPG/JPEG/PDF; uppercase suffix; missing MIME; mismatched MIME/header; zero bytes; exact 10 MiB boundary; one byte over. Define `validateChatAttachment(file: File): Promise<{ file: File } | { error: string }>` and `formatAttachmentSize(bytes: number): string` in the helper.
- [x] Run `yarn --cwd frontend test src/shared/lib/chat-attachment.test.ts`; confirm failure because the helper is missing.
- [x] Implement the helper and rerun its tests; require pass.
- [x] Add the picker and selected-file state to `ChatPanel`. Send `message ?? ''` and the validated selected file via native attachments. Keep existing text-only behavior. Guard asynchronous file selection against replacement, removal, and unmount.
- [x] Add `ChatAttachment` with validated local/remote File input, safe text-rendered filenames, JPEG preview and a download link using an object URL. Revoke URLs on file replacement/unmount. Keep this component mounted when the chat panel is hidden.
- [x] Render `attachedFiles` alongside each message without changing message identity, sender alignment, or the continuous subscription.

## Task 2: Verification and review gate

- [x] Run backend and frontend typecheck using the repository commands; require exit 0.
- [x] Run `yarn --cwd backend lint`, `yarn --cwd backend test --runInBand`, and `yarn --cwd frontend test`; require exit 0.
- [x] In two connected desktop browsers, send each supported format with and without text, verify preview/download, rejected files, send state, and draft preservation on failure. Specifically verify that file-only messages are received; a mock of `send` cannot establish this SDK behavior.
- [x] Close the panel, receive a file, reopen it, and verify the attachment remains. Verify late join/rejoin starts without earlier attachments. Check object URL cleanup and replacement/removal of selected files. The user confirmed the two-browser checks passed.
- [x] Report the results and stop for review. Do not commit, start moderation, or mark unverified live behavior as passed.

## Execution Notes

- Implemented validation, selection/removal, optional captions, sending state, JPEG previews, PDF cards, and downloads. No dependencies added.
- Independent review found that empty-text attachments are lost by the installed SDK. Reproduced in a real SDK packet loopback, then fixed by sending one transport space for file-only messages and hiding whitespace-only text in the UI. Compression remains unchanged.
- Independent review also found malformed legacy attachment payloads could crash rendering. Added container guards and File validation; regression tests cover non-File inputs.
- Continue in the existing `meeting-room` checkout to preserve and extend the uncommitted chat implementation. No commits or moderation changes.
- Live two-browser verification was completed and confirmed by the user on 2026-11-30. Packet-loopback tests additionally cover SDK transport.

Final automated results: backend/frontend typecheck, backend lint, backend Jest (14 tests), frontend Vitest (39 tests), and `git diff --check` passed. Existing envFile deprecation and Node VM Modules experimental warnings remain. Independent follow-up review found no remaining substantive issues.
