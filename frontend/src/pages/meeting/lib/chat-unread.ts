type ChatEntry = {
  from?: { identity: string; isLocal?: boolean };
};

// LiveKit appends messages and updates streamed chunks in place, including files.
export function createChatUnread() {
  let processed = 0;
  let unread = 0;

  return (messages: readonly ChatEntry[], localIdentity: string, open: boolean) => {
    if (messages.length < processed) {
      processed = 0;
      unread = 0;
    }
    if (open) {
      unread = 0;
    } else {
      for (let index = processed; index < messages.length; index++) {
        const { from } = messages[index];
        if (from && !from.isLocal && from.identity !== localIdentity) unread++;
      }
    }
    processed = messages.length;
    return unread;
  };
}
