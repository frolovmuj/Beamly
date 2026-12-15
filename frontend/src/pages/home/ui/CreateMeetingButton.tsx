import { useState } from 'react';

import { useNavigate } from 'react-router';

import { useMutation } from '@tanstack/react-query';
import { observer } from 'mobx-react-lite';
import { useTranslation } from 'react-i18next';

import { createMeeting } from '@entities/meeting';
import { authStore } from '@entities/session';

import { ApiError } from '@shared/api';

export const CreateMeetingButton = observer(() => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const createMutation = useMutation({ mutationFn: createMeeting });
  const waitingForSession = authStore.status === 'loading';

  const onClick = async () => {
    if (authStore.status !== 'authenticated') {
      navigate('/auth');
      return;
    }

    setErrorKey(null);

    try {
      const meeting = await createMutation.mutateAsync();
      navigate(`/m/${meeting.id}`);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        navigate('/auth');
        return;
      }

      setErrorKey(
        caught instanceof ApiError && caught.status === 429
          ? 'home.errors.tooMany'
          : 'home.errors.createFailed',
      );
    }
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        className="cta animate-in fade-in slide-in-from-bottom-4 fill-mode-both duration-700 ease-out delay-150 motion-reduce:animate-none"
        disabled={waitingForSession || createMutation.isPending}
        onClick={() => {
          void onClick();
        }}
      >
        <span>
          {createMutation.isPending ? t('home.creating') : t('home.create')}
        </span>
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </button>
      {errorKey ? <p className="text-sm text-red-300">{t(errorKey)}</p> : null}
    </div>
  );
});
