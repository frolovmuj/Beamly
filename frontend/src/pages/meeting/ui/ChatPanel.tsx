import {
  type ReactNode,
  type SubmitEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { useChat, useLocalParticipant } from '@livekit/components-react';
import { cn } from 'cn';
import { Paperclip, Send, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import {
  type ChatAttachmentError,
  formatAttachmentSize,
  validateChatAttachment,
} from '../lib/chat-attachment';
import { prepareChatDraft } from '../lib/chat-draft';
import { createChatUnread } from '../lib/chat-unread';
import { formatChatTime } from '../lib/format-chat-time';
import { ChatAttachment } from './ChatAttachment';

const OPEN_CLASSES =
  'flex flex-col rounded-3xl border border-white/[0.08] bg-white/[0.025] p-5 min-h-0 w-[min(344px,calc(100vw-32px))] max-xl:fixed max-xl:inset-y-4 max-xl:right-4 max-xl:z-40 max-xl:bg-[#171717] max-xl:shadow-2xl xl:static xl:w-[344px] xl:shrink-0';

const attachmentErrorKeys: Record<ChatAttachmentError, string> = {
  unavailable: 'meeting.chat.errors.unavailable',
  empty: 'meeting.chat.errors.empty',
  too_large: 'meeting.chat.errors.tooLarge',
  wrong_type: 'meeting.chat.errors.wrongType',
  content_mismatch: 'meeting.chat.errors.contentMismatch',
  unreadable: 'meeting.chat.errors.unreadable',
};

export function ChatPanel({
  open,
  onClose,
  onUnreadChange,
}: {
  open: boolean;
  onClose: () => void;
  onUnreadChange: (count: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const { chatMessages, isSending, send } = useChat();
  const { localParticipant } = useLocalParticipant();
  const [countUnread] = useState(createChatUnread);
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
    if ('error' in result) toast(t(attachmentErrorKeys[result.error]));
    else setAttachment(result.file);
  }

  useEffect(() => {
    if (open && list.current) {
      list.current.scrollTop = list.current.scrollHeight;
    }
  }, [chatMessages, open]);

  useEffect(() => {
    onUnreadChange(countUnread(chatMessages, localParticipant.identity, open));
  }, [chatMessages, countUnread, localParticipant.identity, onUnreadChange, open]);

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
      toast(t('meeting.chat.sendFailed'));
    } finally {
      sendInFlight.current = false;
      setSending(false);
    }
  }

  return (
    <RoomPanelFrame
      id="meeting-chat"
      title={t('meeting.chat.title')}
      closeLabel={t('meeting.chat.close')}
      open={open}
      onClose={onClose}
    >
      <div
        ref={list}
        role="log"
        aria-labelledby="meeting-chat-title"
        className="my-3 min-h-0 flex-1 overflow-y-auto"
      >
        {chatMessages.length === 0 ? (
          <p className="mt-3.5 text-sm text-white/60">{t('meeting.chat.empty')}</p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {chatMessages.map(
              ({ id, from, message: text, attachedFiles, timestamp }) => {
                const isLocal = !from || from.identity === localParticipant.identity;
                const sentAt = formatChatTime(timestamp);

                return (
                  <li
                    key={id}
                    className={cn(
                      'max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm',
                      isLocal
                        ? 'self-end bg-white/10'
                        : 'self-start bg-white/[0.04]',
                    )}
                  >
                    {isLocal ? null : (
                      <p className="mb-0.5 text-xs font-medium wrap-anywhere text-white/60">
                        {from.name ||
                          from.identity ||
                          t('meeting.participant.fallback')}
                      </p>
                    )}
                    {typeof text === 'string' && text.trim() ? (
                      <p className="wrap-anywhere whitespace-pre-wrap">{text}</p>
                    ) : null}
                    {attachedFiles && !Array.isArray(attachedFiles) ? (
                      <p className="mt-2 text-xs text-white/70">
                        {t('meeting.chat.attachmentUnavailable')}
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
                    {sentAt ? (
                      <time
                        className={cn(
                          'mt-1.5 block text-[11px] leading-none text-white/45',
                          isLocal ? 'text-right' : 'text-left',
                        )}
                      >
                        {sentAt}
                      </time>
                    ) : null}
                  </li>
                );
              },
            )}
          </ul>
        )}
      </div>
      {attachment ? (
        <div className="mb-2 flex items-center gap-2 rounded-2xl bg-white/5 p-2 text-xs">
          <div className="min-w-0 flex-1">
            <p className="truncate" title={attachment.name}>
              {attachment.name}
            </p>
            <p className="text-white/65">
              {formatAttachmentSize(attachment.size, i18n.language, (unit) =>
                t(`meeting.chat.units.${unit}`),
              )}
            </p>
          </div>
          <button
            type="button"
            aria-label={t('meeting.chat.removeFile')}
            disabled={busy}
            onClick={() => {
              selectionVersion.current += 1;
              setAttachment(null);
            }}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-50"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      ) : null}
      <p role="status" className="text-xs text-white/60">
        {busy
          ? t('meeting.chat.sending')
          : validating
            ? t('meeting.chat.checkingFile')
            : ''}
      </p>
      <form className="mt-auto flex shrink-0 items-center gap-2" onSubmit={submit}>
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
          aria-label={t('meeting.chat.attach')}
          title={t('meeting.chat.attachHint')}
          disabled={busy}
          onClick={() => picker.current?.click()}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-white/70 hover:bg-white/10 disabled:opacity-50"
        >
          <Paperclip aria-hidden="true" className="size-5" />
        </button>
        <input
          type="text"
          aria-label={t('meeting.chat.message')}
          placeholder={t('meeting.chat.message')}
          value={draft}
          disabled={busy}
          onChange={(event) => setDraft(event.target.value)}
          className="h-11 min-w-0 flex-1 rounded-[22px] border border-white/10 bg-white/5 px-4 text-sm text-white placeholder:text-white/55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e6e6e6]"
        />
        <button
          type="submit"
          aria-label={t('meeting.chat.send')}
          disabled={busy || validating || (message === null && !attachment)}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white/8 text-white/60 hover:bg-white/15 disabled:opacity-50"
        >
          <Send aria-hidden="true" className="size-4" />
        </button>
      </form>
    </RoomPanelFrame>
  );
}

export function RoomPanelFrame({
  id,
  title,
  closeLabel,
  open,
  onClose,
  children,
}: {
  id: string;
  title: string;
  closeLabel: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = `${id}-title`;
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open || !window.matchMedia('(width < 80rem)').matches) return;
    const trigger = document.activeElement;
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <>
      {open ? (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          className="fixed inset-0 z-30 bg-black/50 max-xl:block xl:hidden"
          onClick={onClose}
        />
      ) : null}
      <aside
        id={id}
        aria-labelledby={titleId}
        className={open ? OPEN_CLASSES : 'hidden'}
      >
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <h2
            id={titleId}
            className="m-0 text-lg font-medium tracking-[.01em] text-white"
          >
            {title}
          </h2>
          <button
            ref={closeButton}
            type="button"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-white/70 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e6e6e6]"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        {children}
      </aside>
    </>
  );
}
