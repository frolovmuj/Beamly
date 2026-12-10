import { type FC, useEffect, useRef, useState } from 'react';

import { useSearchParams } from 'react-router';

import { githubErrorMessage, telegramErrorMessage } from '@shared/api/auth';
import { LoginForm } from '@shared/ui/LoginForm';
import { SignupForm } from '@shared/ui/SignupForm';

import { AuthArtwork } from './AuthArtwork';
import './auth-page.css';

export const AuthPage: FC = () => {
  const [params] = useSearchParams();
  const errorCode = params.get('error');
  const errorMessage = errorCode?.startsWith('telegram_')
    ? telegramErrorMessage(errorCode)
    : githubErrorMessage(errorCode);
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
      {errorMessage ? (
        <p className="auth-page__error" role="alert">
          {errorMessage}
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
