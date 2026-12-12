import type { UseFormRegisterReturn } from 'react-hook-form';

import { CardDescription, CardHeader, CardTitle } from '@shared/ui/Card';
import { Field, FieldLabel } from '@shared/ui/Field';
import { Input } from '@shared/ui/Input';

export function AuthFormHeader({ login }: { login: boolean }) {
  return (
    <CardHeader>
      <p className="auth-form__brand">Beamly</p>
      <CardTitle className="auth-form__title">
        {login ? 'Welcome back' : 'Create your account'}
      </CardTitle>
      <CardDescription className="auth-form__description">
        {login ? 'Sign in' : 'Sign up'} to start or join a meeting.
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
  return (
    <Field className="auth-form__field">
      <FieldLabel htmlFor="email">Email</FieldLabel>
      <Input
        id="email"
        type="email"
        placeholder="you@example.com"
        {...registration}
        required={required}
      />
      {error && <p className="text-sm text-red-300">{error}</p>}
    </Field>
  );
}
