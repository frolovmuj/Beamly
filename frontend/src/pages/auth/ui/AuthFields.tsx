import type { UseFormRegisterReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { CardDescription, CardHeader, CardTitle } from '@shared/ui/Card';
import { Field, FieldLabel } from '@shared/ui/Field';
import { Input } from '@shared/ui/Input';

export function AuthFormHeader({ login }: { login: boolean }) {
  const { t } = useTranslation();

  return (
    <CardHeader>
      <p className="auth-form__brand">Beamly</p>
      <CardTitle className="auth-form__title">
        {t(login ? 'auth.login.title' : 'auth.signup.title')}
      </CardTitle>
      <CardDescription className="auth-form__description">
        {t(login ? 'auth.login.description' : 'auth.signup.description')}
      </CardDescription>
    </CardHeader>
  );
}

type EmailFieldProps = {
  registration: UseFormRegisterReturn<'email'>;
  error?: string;
  required?: boolean;
};

export function EmailField({ registration, error, required }: EmailFieldProps) {
  const { t } = useTranslation();

  return (
    <Field className="auth-form__field">
      <FieldLabel htmlFor="email">{t('auth.email')}</FieldLabel>
      <Input
        id="email"
        type="email"
        placeholder={t('auth.emailPlaceholder')}
        {...registration}
        required={required}
      />
      {error && <p className="text-sm text-red-300">{t(error)}</p>}
    </Field>
  );
}
