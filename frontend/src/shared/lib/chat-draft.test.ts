import { describe, expect, it } from 'vitest';

import { prepareChatDraft } from './chat-draft';

describe('prepareChatDraft', () => {
  it('returns null for empty and whitespace-only drafts', () => {
    expect(prepareChatDraft('')).toBeNull();
    expect(prepareChatDraft('   \n\t')).toBeNull();
  });

  it('trims a message and keeps the inner text', () => {
    expect(prepareChatDraft('  привет  ')).toBe('привет');
    expect(prepareChatDraft(' а \n б ')).toBe('а \n б');
  });

  it('uses a transport space for file-only messages so LiveKit emits a text chunk', () => {
    expect(prepareChatDraft('', true)).toBe(' ');
    expect(prepareChatDraft(' \n ', true)).toBe(' ');
    expect(prepareChatDraft(' text ', true)).toBe('text');
  });
});
