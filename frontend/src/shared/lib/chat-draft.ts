export function prepareChatDraft(
  value: string,
  hasAttachment = false,
): string | null {
  const message = value.trim();

  if (message.length === 0) {
    // LiveKit's chat receiver needs a text chunk to associate attached file streams.
    return hasAttachment ? ' ' : null;
  }

  return message;
}
