import { useEffect, useState } from 'react';

import { Download, FileText } from 'lucide-react';

import {
  formatAttachmentSize,
  validateChatAttachment,
} from '@shared/lib/chat-attachment';

export function ChatAttachment({
  file,
  onReady,
}: {
  file: File;
  onReady: () => void;
}) {
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let url: string | undefined;
    setPreview(null);
    setFailed(false);

    void validateChatAttachment(file).then((result) => {
      if (!active) return;
      if ('error' in result) {
        setFailed(true);
        return;
      }
      url = URL.createObjectURL(result.file);
      setPreview({ file: result.file, url });
      onReady();
    });

    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file, onReady]);

  if (failed)
    return <p className="mt-2 text-xs text-white/70">Вложение недоступно</p>;
  if (!preview) return <p className="mt-2 text-xs text-white/70">Проверка файла…</p>;

  return (
    <div className="mt-2 flex min-w-0 flex-col gap-2">
      {preview.file.type === 'image/jpeg' ? (
        <img
          src={preview.url}
          alt={preview.file.name}
          onLoad={onReady}
          className="max-h-48 w-full rounded-lg object-contain"
        />
      ) : (
        <FileText aria-hidden="true" className="size-6 text-white/75" />
      )}
      <span className="text-xs wrap-anywhere">{preview.file.name}</span>
      <a
        href={preview.url}
        download={preview.file.name}
        className="flex items-center gap-2 rounded text-xs underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-white"
      >
        <Download aria-hidden="true" className="size-3 shrink-0" />
        Скачать · {formatAttachmentSize(preview.file.size)}
      </a>
    </div>
  );
}
