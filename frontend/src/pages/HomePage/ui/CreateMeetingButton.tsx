import { useState } from 'react';

import { useNavigate } from 'react-router';

import { useMutation } from '@tanstack/react-query';
import { observer } from 'mobx-react-lite';

import { ApiError } from '@shared/api/client';
import { createMeeting } from '@shared/api/meetings';
import { authStore } from '@shared/auth/auth-store';

export const CreateMeetingButton = observer(() => {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const createMutation = useMutation({ mutationFn: createMeeting });
  const waitingForSession = authStore.status === 'loading';

  const onClick = async () => {
    if (authStore.status !== 'authenticated') {
      navigate('/login');
      return;
    }

    setError(null);

    try {
      const meeting = await createMutation.mutateAsync();
      navigate(`/m/${meeting.id}`);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        navigate('/login');
        return;
      }

      setError(
        caught instanceof ApiError && caught.status === 429
          ? 'Слишком много встреч. Попробуйте позже.'
          : 'Не удалось создать встречу',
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
          {createMutation.isPending ? 'Создаём…' : 'Создать встречу'}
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
      {error ? <p className="text-sm text-red-300">{error}</p> : null}
    </div>
  );
});
