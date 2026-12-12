import { describe, expect, it } from 'vitest';

import { formatAttachmentSize, validateChatAttachment } from './chat-attachment';

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const pdf = new TextEncoder().encode('%PDF-1.7');

describe('validateChatAttachment', () => {
  it.each([null, {}, { name: 'photo.jpg' }, 'not a file'])(
    'rejects malformed incoming attachment %j',
    async (value) => {
      await expect(validateChatAttachment(value)).resolves.toHaveProperty('error');
    },
  );
  it.each(['photo.jpg', 'photo.jpeg', 'PHOTO.JPEG'])('accepts %s', async (name) => {
    const file = new File([jpeg], name, { type: 'image/jpeg' });
    expect(await validateChatAttachment(file)).toEqual({ file });
  });

  it('accepts PDF and normalizes a missing MIME', async () => {
    const result = await validateChatAttachment(new File([pdf], 'report.PDF'));
    expect('file' in result && result.file.type).toBe('application/pdf');
    expect('file' in result && result.file.name).toBe('report.PDF');
  });

  it('normalizes JPEG with a missing MIME', async () => {
    const result = await validateChatAttachment(new File([jpeg], 'photo.jpg'));
    expect('file' in result && result.file.type).toBe('image/jpeg');
  });

  it.each([
    new File([jpeg], 'photo.png', { type: 'image/jpeg' }),
    new File([jpeg], 'jpg', { type: 'image/jpeg' }),
    new File([jpeg], 'photo.jpg', { type: 'application/pdf' }),
    new File([pdf], 'photo.jpg', { type: 'image/jpeg' }),
    new File([jpeg], 'report.pdf', { type: 'application/pdf' }),
    new File(['fake'], 'report.pdf', { type: 'application/pdf' }),
    new File([], 'empty.jpg', { type: 'image/jpeg' }),
  ])('rejects an unsupported, mismatched or empty file: $name', async (file) => {
    expect(await validateChatAttachment(file)).toHaveProperty('error');
  });

  it('accepts exactly 10 MiB and rejects one byte more', async () => {
    const bytes = new Uint8Array(10 * 1024 * 1024);
    bytes.set(jpeg);
    expect(
      await validateChatAttachment(new File([bytes], 'limit.jpg')),
    ).toHaveProperty('file');
    expect(
      await validateChatAttachment(
        new File([bytes, new Uint8Array(1)], 'large.jpg'),
      ),
    ).toHaveProperty('error');
  });

  it('reports an unreadable file', async () => {
    const file = new File([jpeg], 'photo.jpg', { type: 'image/jpeg' });
    Object.defineProperty(file, 'slice', {
      value: () => {
        throw new Error('unreadable');
      },
    });
    expect(await validateChatAttachment(file)).toEqual({
      error: 'Не удалось прочитать файл',
    });
  });
});

describe('formatAttachmentSize', () => {
  it('formats bytes, KiB and MiB for Russian UI', () => {
    expect(formatAttachmentSize(4)).toBe('4 Б');
    expect(formatAttachmentSize(1024)).toBe('1 КБ');
    expect(formatAttachmentSize(1536)).toBe('1,5 КБ');
    expect(formatAttachmentSize(10 * 1024 * 1024)).toBe('10 МБ');
  });
});
