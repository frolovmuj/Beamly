export type TelegramUser = {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
};

export type TelegramChat = {
  id: number;
  type: string;
};

export type TelegramMessage = {
  message_id: number;
  message_thread_id?: number;
  from?: TelegramUser;
  chat: TelegramChat;
  text?: string;
};

export type TelegramUpdate = {
  update_id: number;
  message?: TelegramMessage;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isTelegramUser(value: unknown): value is TelegramUser {
  return (
    isRecord(value) &&
    typeof value.id === 'number' &&
    (value.is_bot === undefined || typeof value.is_bot === 'boolean') &&
    (value.first_name === undefined || typeof value.first_name === 'string') &&
    (value.last_name === undefined || typeof value.last_name === 'string') &&
    (value.username === undefined || typeof value.username === 'string')
  );
}

function isTelegramMessage(value: unknown): value is TelegramMessage {
  return (
    isRecord(value) &&
    typeof value.message_id === 'number' &&
    (value.message_thread_id === undefined ||
      typeof value.message_thread_id === 'number') &&
    (value.from === undefined || isTelegramUser(value.from)) &&
    isRecord(value.chat) &&
    typeof value.chat.id === 'number' &&
    typeof value.chat.type === 'string' &&
    (value.text === undefined || typeof value.text === 'string')
  );
}

export function isTelegramUpdate(value: unknown): value is TelegramUpdate {
  return (
    isRecord(value) &&
    typeof value.update_id === 'number' &&
    (value.message === undefined || isTelegramMessage(value.message))
  );
}
