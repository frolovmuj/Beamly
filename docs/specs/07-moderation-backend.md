# 07. Meeting moderation API

Status: implemented for review. Depends on [06](06-chat.md). The December 13 request extends the original host-only scope to delegated moderators and blocked re-entry. Run typecheck, lint and Jest before [08](08-host-controls.md).

Plan: [.cursor/plans/iteration-1-livekit.md](../../.cursor/plans/iteration-1-livekit.md).

## Review

Stop when this spec is ready. Do not commit it, and do not start the next spec, until the user has reviewed it and explicitly approved moving on.

## Access rules for review

- The creator (`Meeting.hostId`) starts as the only host. Only the host may appoint or demote moderators, including guests. Other participants have no moderation privileges by default.
- Moderators may act on ordinary participants, not other moderators. The host can also moderate moderators. Neither role can target the host or itself. A non-host caller must be present in LiveKit. Neither client metadata nor request bodies establish the caller's authority.
- A signed-in account takes precedence over a guest cookie. A guest receives a signed HttpOnly cookie specific to the meeting, so reloading or changing a display name does not change their identity. A fresh browser profile or cleared cookies can create a new guest. This is not a person-wide ban.
- Roles and blocks last until revoked or until the meeting expires, not merely until the last participant leaves. Chat and recordings are not stored. Apply the additive `MeetingModeration` table before serving requests with the new API. See [deployment](../deployment.md#database-initialization).

## Contract

Under `/api/meetings/:id`, all actions validate the meeting and the actor. Send JSON for POST requests. Moderation mutations return 204 on success, 403 for denied actions.

| Method | Path | Body or response |
| --- | --- | --- |
| GET | `/moderation` | `{ role, hostIdentity, moderators, blocked }`. Only host and moderators receive blocked entries `{ identity, name, requested }`. |
| POST | `/mute` | `{ identity, source: 'microphone' or 'camera' }`. The server finds the published track in LiveKit and mutes it once. No unmute or screen-share control. |
| POST | `/remove` | `{ identity }`. Store a block before removing the participant from LiveKit Cloud. If removal fails, retry while the participant is present. |
| POST | `/role` | `{ identity, moderator: boolean }`. Host only, live targets only. |
| POST | `/unblock` | `{ identity }`. Clear the block and any pending request. Never restore moderator privileges automatically. |

A blocked `/token` request records one pending request and returns `403 join_requested`, not a LiveKit token. The returning participant can explicitly retry after approval. Other attendees still join directly. No client receives a `roomAdmin` grant.
