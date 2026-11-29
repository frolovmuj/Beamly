import { type SubmitEvent, useCallback, useEffect, useRef, useState } from 'react';

import { useChat, useLocalParticipant } from '@livekit/components-react';
import { Paperclip, Send, X } from 'lucide-react';
import { toast } from 'sonner';

import {
  formatAttachmentSize,
  validateChatAttachment,
} from '@shared/lib/chat-attachment';
import { prepareChatDraft } from '@shared/lib/chat-draft';

import { ChatAttachment } from './ChatAttachment';

export function ChatPanel({ open }: { open: boolean }) {
  const { chatMessages, isSending, send } = useChat();
  const { localParticipant } = useLocalParticipant();
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [validating, setValidating] = useState(false);
  const [sending, setSending] = useState(false);
  const selectionVersion = useRef(0);
  const sendInFlight = useRef(false);
  const picker = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const message = prepareChatDraft(draft, attachment !== null);
  const busy = isSending || sending;

  const scrollToBottom = useCallback(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, []);

  useEffect(
    () => () => {
      selectionVersion.current += 1;
    },
    [],
  );

  async function selectFile(file: File) {
    const version = ++selectionVersion.current;
    setValidating(true);
    setAttachment(null);
    const result = await validateChatAttachment(file);
    if (version !== selectionVersion.current) return;
    setValidating(false);
    if ('error' in result) toast(result.error);
    else setAttachment(result.file);
  }

  useEffect(() => {
    if (open && list.current) {
      list.current.scrollTop = list.current.scrollHeight;
    }
  }, [chatMessages, open]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      (message === null && !attachment) ||
      busy ||
      validating ||
      sendInFlight.current
    ) {
      return;
    }

    sendInFlight.current = true;
    setSending(true);
    try {
      await send(
        message ?? '',
        attachment ? { attachments: [attachment] } : undefined,
      );
      setDraft((current) => (current === draft ? '' : current));
      setAttachment(null);
    } catch {
      toast('Не удалось отправить сообщение');
    } finally {
      sendInFlight.current = false;
      setSending(false);
    }
  }

  return (
    <div hidden={!open} className="min-h-0 shrink-0 pt-4 pr-4 pb-28">
      <section
        id="meeting-chat"
        aria-labelledby="meeting-chat-title"
        className="flex h-full w-80 flex-col rounded-3xl border border-white/35 bg-white/10 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] backdrop-blur-xl"
      >
        <h2 id="meeting-chat-title" className="shrink-0 text-base font-semibold">
          Чат
        </h2>
        <div
          ref={list}
          role="log"
          aria-labelledby="meeting-chat-title"
          className="my-3 min-h-0 flex-1 overflow-y-auto"
        >
          {chatMessages.length === 0 ? (
            <p className="text-sm text-white/70">Пока нет сообщений</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {chatMessages.map(({ id, from, message: text, attachedFiles }) => {
                const isLocal = !from || from.identity === localParticipant.identity;

                return (
                  <li
                    key={id}
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                      isLocal ? 'self-end bg-white/20' : 'self-start bg-black/25'
                    }`}
                  >
                    {isLocal ? null : (
                      <p className="mb-0.5 text-xs font-medium wrap-anywhere text-white/75">
                        {from.name || from.identity || 'Участник'}
                      </p>
                    )}
                    {typeof text === 'string' && text.trim() ? (
                      <p className="wrap-anywhere whitespace-pre-wrap">{text}</p>
                    ) : null}
                    {attachedFiles && !Array.isArray(attachedFiles) ? (
                      <p className="mt-2 text-xs text-white/70">
                        Вложение недоступно
                      </p>
                    ) : null}
                    {Array.isArray(attachedFiles)
                      ? attachedFiles.map((file, index) => (
                          <ChatAttachment
                            key={index}
                            file={file}
                            onReady={scrollToBottom}
                          />
                        ))
                      : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {attachment ? (
          <div className="mb-2 flex items-center gap-2 rounded-xl bg-black/20 p-2 text-xs">
            <div className="min-w-0 flex-1">
              <p className="truncate" title={attachment.name}>
                {attachment.name}
              </p>
              <p className="text-white/65">
                {formatAttachmentSize(attachment.size)}
              </p>
            </div>
            <button
              type="button"
              aria-label="Убрать файл"
              disabled={busy}
              onClick={() => {
                selectionVersion.current += 1;
                setAttachment(null);
              }}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-50"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
        ) : null}
        <p role="status" className="text-xs text-white/65">
          {busy ? 'Отправка…' : validating ? 'Проверка файла…' : ''}
        </p>
        <form className="flex shrink-0 items-center gap-2" onSubmit={submit}>
          <input
            ref={picker}
            type="file"
            accept=".jpg,.jpeg,.pdf,image/jpeg,application/pdf"
            tabIndex={-1}
            aria-hidden="true"
            className="hidden"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void selectFile(file);
            }}
          />
          <button
            type="button"
            aria-label="Прикрепить файл"
            title="JPG, JPEG или PDF, до 10 МБ"
            disabled={busy}
            onClick={() => picker.current?.click()}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-50"
          >
            <Paperclip aria-hidden="true" className="size-4" />
          </button>
          <input
            type="text"
            aria-label="Сообщение"
            placeholder="Сообщение"
            value={draft}
            disabled={busy}
            onChange={(event) => setDraft(event.target.value)}
            className="h-10 min-w-0 flex-1 rounded-full border border-white/30 bg-black/25 px-3 text-sm placeholder:text-white/65 focus-visible:outline-2 focus-visible:outline-white"
          />
          <button
            type="submit"
            aria-label="Отправить"
            disabled={busy || validating || (message === null && !attachment)}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-50"
          >
            <Send aria-hidden="true" className="size-4" />
          </button>
        </form>
      </section>
    </div>
  );
}
