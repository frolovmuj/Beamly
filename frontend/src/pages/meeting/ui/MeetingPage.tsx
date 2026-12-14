import { useEffect, useRef, useState } from 'react';

import { Link, useParams } from 'react-router';

import { useMutation } from '@tanstack/react-query';
import { observer } from 'mobx-react-lite';

import {
  type MeetingJoinFailure,
  issueMeetingToken,
  meetingJoinFailure,
} from '@entities/meeting';
import { authStore } from '@entities/session';
import { Button, buttonVariants } from '@shared/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@shared/ui/Card';
import { Input } from '@shared/ui/Input';

import { MeetingRoom } from './MeetingRoom';
import './guest-join.css';

const failureCopy: Record<
  Exclude<MeetingJoinFailure, 'name'>,
  { title: string; message: string }
> = {
  not_found: {
    title: 'Встреча не найдена',
    message: 'Ссылка недействительна или срок встречи истёк.',
  },
  full: {
    title: 'Встреча заполнена',
    message: 'Уже восемь участников. Войти нельзя.',
  },
  requested: {
    title: 'Запрос на вступление отправлен',
    message: 'Дождитесь одобрения модератора, затем проверьте доступ к встрече.',
  },
  other: {
    title: 'Не удалось войти',
    message: 'Попробуйте ещё раз чуть позже.',
  },
};

export const MeetingPage = observer(() => {
  const { id = '' } = useParams();
  const [displayName, setDisplayName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [connectionFailed, setConnectionFailed] = useState(false);
  const [waitingForAuth, setWaitingForAuth] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const requestedId = useRef<string | null>(null);
  const pendingGuestName = useRef<string | null>(null);
  const tokenMutation = useMutation({
    mutationFn: (input: { meetingId: string; displayName?: string }) =>
      issueMeetingToken(input.meetingId, input.displayName),
  });

  useEffect(() => {
    if (!id || authStore.status === 'loading') {
      return;
    }

    if (authStore.status === 'authenticated') {
      pendingGuestName.current = null;
      setWaitingForAuth(false);

      if (requestedId.current !== id) {
        requestedId.current = id;
        tokenMutation.mutate({ meetingId: id });
      }

      return;
    }

    if (pendingGuestName.current !== null) {
      const name = pendingGuestName.current;
      pendingGuestName.current = null;
      setWaitingForAuth(false);
      tokenMutation.mutate({ meetingId: id, displayName: name });
    }
  }, [authStore.status, id]);

  useEffect(() => {
    setConnectionFailed(false);
    setCheckingAccess(false);
  }, [id]);

  const sameMeeting = tokenMutation.variables?.meetingId === id;
  const failure =
    sameMeeting && tokenMutation.isError
      ? meetingJoinFailure(tokenMutation.error)
      : null;

  const requestToken = (name?: string) => {
    if (!id) {
      return;
    }

    tokenMutation.mutate({ meetingId: id, displayName: name });
  };

  if (!id) {
    return (
      <MeetingNotice
        title={failureCopy.not_found.title}
        message={failureCopy.not_found.message}
      />
    );
  }

  const retry = () => {
    requestToken(
      authStore.status === 'authenticated' ? undefined : displayName.trim() || undefined,
    );
    setConnectionFailed(false);
  };

  const checkAccess = () => {
    if (checkingAccess || !tokenMutation.variables) {
      return;
    }

    setCheckingAccess(true);
    tokenMutation.mutate(tokenMutation.variables, {
      onSettled: () => setCheckingAccess(false),
    });
  };

  if (connectionFailed) {
    return (
      <MeetingNotice title={failureCopy.other.title} message={failureCopy.other.message}>
        <Button type="button" onClick={retry}>
          Попробовать снова
        </Button>
        <Link to="/" className={buttonVariants({ variant: 'outline' })}>
          На главную
        </Link>
      </MeetingNotice>
    );
  }

  if (sameMeeting && tokenMutation.isSuccess && tokenMutation.data) {
    return (
      <MeetingRoom
        token={tokenMutation.data.token}
        livekitUrl={tokenMutation.data.livekitUrl}
        onFatal={() => setConnectionFailed(true)}
      />
    );
  }

  const notice = sameMeeting && checkingAccess ? 'requested' : failure;

  if (authStore.status === 'authenticated' && !notice) {
    return <MeetingNotice title="Встреча" message="Получаем доступ к встрече…" />;
  }

  if (notice && (notice !== 'name' || authStore.status === 'authenticated')) {
    const copy = notice === 'name' ? failureCopy.other : failureCopy[notice];

    return (
      <MeetingNotice title={copy.title} message={copy.message}>
        {notice === 'requested' ? (
          <Button type="button" onClick={checkAccess} disabled={checkingAccess}>
            {checkingAccess ? 'Проверяем доступ…' : 'Проверить доступ'}
          </Button>
        ) : null}
        {notice === 'other' ? (
          <Button type="button" onClick={retry}>
            Попробовать снова
          </Button>
        ) : null}
        <Link to="/" className={buttonVariants({ variant: 'outline' })}>
          На главную
        </Link>
      </MeetingNotice>
    );
  }

  const onSubmit = (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    const name = displayName.trim();

    if (name.length < 1 || name.length > 40) {
      setNameError('Введите имя от 1 до 40 символов');
      return;
    }

    setNameError(null);
    if (authStore.status === 'loading') {
      pendingGuestName.current = name;
      setWaitingForAuth(true);
      return;
    }

    setWaitingForAuth(false);
    requestToken(authStore.status === 'authenticated' ? undefined : name);
  };

  const isSubmitting = waitingForAuth || tokenMutation.isPending;

  return (
    <MeetingFrame>
      <CardHeader className="guest-join-card__header">
        <CardTitle>Как вас представить</CardTitle>
        <CardDescription>Имя увидят остальные участники встречи.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="guest-join-form" onSubmit={onSubmit}>
          <Input
            type="text"
            name="display-name"
            value={displayName}
            autoComplete="nickname"
            placeholder="Имя"
            aria-label="Имя"
            className="guest-join-form__input"
            onChange={(event) => {
              setDisplayName(event.target.value);
              setNameError(null);
            }}
          />
          {nameError || failure === 'name' ? (
            <p className="guest-join-form__error">
              {nameError ?? 'Введите имя от 1 до 40 символов'}
            </p>
          ) : null}
          <Button type="submit" className="guest-join-form__submit" disabled={isSubmitting}>
            {isSubmitting ? <span className="guest-join-form__spinner" aria-hidden="true" /> : null}
            {isSubmitting ? 'Подключаемся…' : 'Войти'}
          </Button>
        </form>
      </CardContent>
    </MeetingFrame>
  );
});

function MeetingNotice({
  title,
  message,
  children,
}: {
  title: string;
  message: string;
  children?: React.ReactNode;
}) {
  return (
    <MeetingFrame>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{message}</CardDescription>
      </CardHeader>
      {children ? (
        <CardContent className="flex flex-wrap gap-3">{children}</CardContent>
      ) : null}
    </MeetingFrame>
  );
}

function MeetingFrame({ children }: { children: React.ReactNode }) {
  return (
    <main className="guest-join-page">
      <Card className="guest-join-card">{children}</Card>
    </main>
  );
}
