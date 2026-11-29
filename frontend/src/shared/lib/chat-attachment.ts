const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export async function validateChatAttachment(
  file: unknown,
): Promise<{ file: File } | { error: string }> {
  if (!(file instanceof File)) return { error: 'Вложение недоступно' };
  if (file.size === 0) return { error: 'Файл пуст' };
  if (file.size > MAX_ATTACHMENT_BYTES)
    return { error: 'Максимальный размер файла — 10 МБ' };

  const extension = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase();
  const mime =
    extension === 'jpg' || extension === 'jpeg'
      ? 'image/jpeg'
      : extension === 'pdf'
        ? 'application/pdf'
        : null;

  if (!mime || (file.type && file.type !== mime)) {
    return { error: 'Выберите файл JPG, JPEG или PDF' };
  }

  try {
    const header = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    const valid =
      mime === 'image/jpeg'
        ? header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff
        : new TextDecoder().decode(header) === '%PDF-';

    if (!valid)
      return {
        error: 'Содержимое файла не соответствует формату JPG, JPEG или PDF',
      };

    return {
      file: file.type
        ? file
        : new File([file], file.name, {
            type: mime,
            lastModified: file.lastModified,
          }),
    };
  } catch {
    return { error: 'Не удалось прочитать файл' };
  }
}

export function formatAttachmentSize(bytes: number): string {
  const unit = bytes >= 1024 * 1024 ? 1024 * 1024 : bytes >= 1024 ? 1024 : 1;
  const label = unit === 1 ? 'Б' : unit === 1024 ? 'КБ' : 'МБ';
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(bytes / unit)} ${label}`;
}
