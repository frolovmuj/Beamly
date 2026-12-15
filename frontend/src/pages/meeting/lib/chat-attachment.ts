const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export type ChatAttachmentError =
  | 'unavailable'
  | 'empty'
  | 'too_large'
  | 'wrong_type'
  | 'content_mismatch'
  | 'unreadable';

export async function validateChatAttachment(
  file: unknown,
): Promise<{ file: File } | { error: ChatAttachmentError }> {
  if (!(file instanceof File)) return { error: 'unavailable' };
  if (file.size === 0) return { error: 'empty' };
  if (file.size > MAX_ATTACHMENT_BYTES) return { error: 'too_large' };

  const extension = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase();
  const mime =
    extension === 'jpg' || extension === 'jpeg'
      ? 'image/jpeg'
      : extension === 'pdf'
        ? 'application/pdf'
        : null;

  if (!mime || (file.type && file.type !== mime)) {
    return { error: 'wrong_type' };
  }

  try {
    const header = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    const valid =
      mime === 'image/jpeg'
        ? header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff
        : new TextDecoder().decode(header) === '%PDF-';

    if (!valid) return { error: 'content_mismatch' };

    return {
      file: file.type
        ? file
        : new File([file], file.name, {
            type: mime,
            lastModified: file.lastModified,
          }),
    };
  } catch {
    return { error: 'unreadable' };
  }
}

export type AttachmentSizeUnit = 'byte' | 'kilobyte' | 'megabyte';

export function formatAttachmentSize(
  bytes: number,
  locale: string,
  translateUnit: (unit: AttachmentSizeUnit) => string,
): string {
  const unit: AttachmentSizeUnit =
    bytes < 1024 ? 'byte' : bytes < 1024 * 1024 ? 'kilobyte' : 'megabyte';
  const divisor =
    unit === 'byte' ? 1 : unit === 'kilobyte' ? 1024 : 1024 * 1024;
  const formatted = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1,
  }).format(bytes / divisor);
  return `${formatted} ${translateUnit(unit)}`;
}
