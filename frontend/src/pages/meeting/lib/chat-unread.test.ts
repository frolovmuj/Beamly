import { expect, it } from 'vitest';

import { createChatUnread } from './chat-unread';

const remote = { id: 'one', from: { identity: 'other' }, message: 'Привет' };
const file = {
  id: 'two',
  from: { identity: 'other' },
  message: ' ',
  attachedFiles: [new File(['test'], 'document.pdf')],
};

it('counts remote text and attachment-only messages once across stream updates', () => {
  const count = createChatUnread();
  expect(count([remote], 'self', false)).toBe(1);
  const updated = { ...remote, message: 'Привет всем' };
  expect(count([updated, file], 'self', false)).toBe(2);
  expect(count([updated, file], 'self', false)).toBe(2);
});

it('ignores local echoes, own identity and missing senders in a batch', () => {
  const count = createChatUnread();
  const messages = [
    { from: { identity: 'self' } },
    { from: { identity: 'local', isLocal: true } },
    { from: undefined },
    remote,
  ];
  expect(count(messages, 'self', false)).toBe(1);
});

it('clears on open, marks arrivals while open as read, and tracks new messages after close', () => {
  const count = createChatUnread();
  expect(count([remote], 'self', false)).toBe(1);
  expect(count([remote], 'self', true)).toBe(0);
  expect(count([remote, file], 'self', true)).toBe(0);
  expect(count([remote, file], 'self', false)).toBe(0);
  const next = { ...remote, id: 'three' };
  expect(count([remote, file, next], 'self', false)).toBe(1);
  expect(count([], 'self', false)).toBe(0);
});
