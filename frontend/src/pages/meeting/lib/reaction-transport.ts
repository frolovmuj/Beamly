const MAX_REACTION_BYTES = 256;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const REACTIONS_TOPIC = 'reactions';

export const REACTION_EMOJI: readonly string[] = [
  '👍',
  '👎',
  '❤️',
  '😂',
  '😮',
  '😢',
  '🎉',
  '👏',
];

export function encodeReaction(emoji: string): Uint8Array<ArrayBuffer> {
  return encoder.encode(JSON.stringify({ emoji }));
}

export function decodeReaction(data: Uint8Array): string | null {
  if (data.byteLength > MAX_REACTION_BYTES) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(decoder.decode(data));
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) return null;

  const shape = parsed as { emoji?: unknown };
  const keys = Object.keys(shape);
  const emoji = shape.emoji;

  return keys.length === 1 &&
    keys[0] === 'emoji' &&
    typeof emoji === 'string' &&
    REACTION_EMOJI.includes(emoji)
    ? emoji
    : null;
}
