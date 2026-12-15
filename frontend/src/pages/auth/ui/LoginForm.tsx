import { useState } from 'react';

import { useNavigate } from 'react-router';

import { zodResolver } from '@hookform/resolvers/zod';
import { cn } from 'cn';
import { type SubmitHandler, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useLoginMutation } from '@entities/session';

import { Button } from '@shared/ui/Button';
import { Card, CardContent } from '@shared/ui/Card';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@shared/ui/Field';
import { Input } from '@shared/ui/Input';

import { authErrorKey } from '../model/auth-error';
import { type LoginValues, loginSchema } from '../model/schemas';
import { AuthFormHeader, EmailField } from './AuthFields';
import { ProviderLinks } from './ProviderLinks';

type LoginFormProps = {
  setIsLogin: (isLogin: boolean) => void;
};

export function LoginForm({
  setIsLogin,
  className,
  ...props
}: React.ComponentProps<'div'> & LoginFormProps) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const loginMutation = useLoginMutation();
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onChange',
  });

  const onSubmit: SubmitHandler<LoginValues> = async (data) => {
    setFormErrorKey(null);

    try {
      await loginMutation.mutateAsync(data);
      navigate('/');
    } catch (error) {
      setFormErrorKey(authErrorKey(error, 'login'));
    }
  };

  return (
    <div className={cn('flex flex-col gap-6', className)} {...props}>
      <Card className="auth-form__card">
        <AuthFormHeader login={true} />
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)}>
            <FieldGroup>
              <EmailField
                registration={register('email')}
                error={errors.email?.message}
                required
              />
              <Field className="auth-form__field">
                <div className="flex items-center">
                  <FieldLabel htmlFor="password">{t('auth.password')}</FieldLabel>
                  <a
                    href="#"
                    className="ml-auto inline-block text-sm underline-offset-4 hover:underline"
                  >
                    {t('auth.forgotPassword')}
                  </a>
                </div>
                <Input
                  id="password"
                  type="password"
                  placeholder={t('auth.passwordPlaceholder')}
                  {...register('password')}
                  required
                />
                {errors.password && (
                  <p className="text-sm text-red-300">
                    {t(errors.password.message ?? '')}
                  </p>
                )}
              </Field>
              {formErrorKey ? (
                <p className="text-sm text-red-300">{t(formErrorKey)}</p>
              ) : null}
              <Field className="auth-form__actions">
                <Button type="submit" disabled={isSubmitting}>
                  {t('auth.signIn')}
                </Button>
              </Field>
              <Field className="auth-form__actions">
                <ProviderLinks />
                <FieldDescription className="auth-form__switch">
                  {t('auth.noAccount')}{' '}
                  <button
                    type="button"
                    className="underline underline-offset-4"
                    onClick={() => setIsLogin(false)}
                  >
                    {t('auth.signUp')}
                  </button>
                </FieldDescription>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
