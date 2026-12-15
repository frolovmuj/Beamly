import { Link, useLocation } from 'react-router';

import { observer } from 'mobx-react-lite';
import { useTranslation } from 'react-i18next';

import { meetingStageStore } from '@entities/meeting';
import { authStore, useLogoutMutation } from '@entities/session';

import { LanguageSwitcher } from '@shared/i18n';
import { Button, buttonVariants } from '@shared/ui/Button';

export const Header = observer(() => {
  const logoutMutation = useLogoutMutation();
  const location = useLocation();
  const { t } = useTranslation();

  if (
    location.pathname === '/' ||
    location.pathname === '/auth' ||
    location.pathname === '/login' ||
    meetingStageStore.open
  ) {
    return null;
  }
  const label = authStore.user?.name || authStore.user?.email;

  return (
    <header className="flex items-center justify-end gap-3 px-4 py-3 sm:px-10">
      <LanguageSwitcher />
      {authStore.status === 'authenticated' && label ? (
        <>
          <span className="text-sm">{label}</span>
          <Button
            type="button"
            variant="outline"
            disabled={logoutMutation.isPending}
            onClick={() => logoutMutation.mutate()}
          >
            {t('header.logout')}
          </Button>
        </>
      ) : null}
      {authStore.status === 'anonymous' ? (
        <Link to="/auth" className={buttonVariants({ variant: 'outline' })}>
          {t('header.signIn')}
        </Link>
      ) : null}
    </header>
  );
});
