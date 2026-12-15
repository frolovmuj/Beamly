import { type FC, useEffect, useRef, useState } from 'react';

import { useSearchParams } from 'react-router';

import { useTranslation } from 'react-i18next';

import { LanguageSwitcher } from '@shared/i18n';

import { LoginForm } from './LoginForm';
import { SignupForm } from './SignupForm';
import { AuthArtwork } from './AuthArtwork';
import './auth-page.css';

function oauthErrorKey(code: string | null): string | null {
  if (!code) {
    return null;
  }

  switch (code) {
    case 'invalid_state':
      return 'auth.errors.github.invalidState';
    case 'github_error':
      return 'auth.errors.github.providerError';
    case 'email_not_verified':
      return 'auth.errors.github.emailNotVerified';
    case 'account_exists':
      return 'auth.errors.github.accountExists';
    case 'telegram_invalid_state':
      return 'auth.errors.telegram.invalidState';
    case 'telegram_error':
      return 'auth.errors.telegram.providerError';
    default:
      return code.startsWith('telegram_')
        ? 'auth.errors.telegram.providerError'
        : 'auth.errors.github.providerError';
  }
}

export const AuthPage: FC = () => {
  const [params] = useSearchParams();
  const { t } = useTranslation();
  const errorKey = oauthErrorKey(params.get('error'));
  const [isLogin, setIsLogin] = useState(true);
  const formHostRef = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      return;
    }
    const frame = requestAnimationFrame(() => {
      formHostRef.current?.querySelector<HTMLElement>('input, button[type="submit"]')?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [isLogin]);

  return (
    <main className={`auth-page${isLogin ? ' auth-page--login' : ' auth-page--signup'}`}>
      <LanguageSwitcher className="fixed right-4 top-4 z-50" />
      {errorKey ? (
        <p className="auth-page__error" role="alert">
          {t(errorKey)}
        </p>
      ) : null}
      <AuthArtwork />
      <div className="auth-page__panel">
        <div className="auth-page__form-host" ref={formHostRef}>
          {isLogin ? (
            <LoginForm setIsLogin={setIsLogin} className="auth-form" />
          ) : (
            <SignupForm setIsLogin={setIsLogin} className="auth-form" />
          )}
        </div>
      </div>
    </main>
  );
};
