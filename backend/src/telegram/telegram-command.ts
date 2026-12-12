export type TelegramCommand = {
  name: string;
  mention: string | null;
};

const COMMAND_PATTERN =
  /^\/([A-Za-z0-9_]{1,32})(?:@([A-Za-z0-9_]{1,32}))?(?:\s|$)/;

export function parseTelegramCommand(text: string): TelegramCommand | null {
  const match = COMMAND_PATTERN.exec(text.trim());

  if (!match) {
    return null;
  }

  return {
    name: match[1].toLowerCase(),
    mention: match[2]?.toLowerCase() ?? null,
  };
}

export function isCommandForBot(
  command: TelegramCommand,
  botUsername: string | null,
): boolean {
  if (!command.mention) {
    return true;
  }

  if (!botUsername) {
    return true;
  }

  return command.mention === botUsername.toLowerCase();
}
