import { useState } from 'react';

import { useNavigate } from 'react-router';

import { zodResolver } from '@hookform/resolvers/zod';
import { cn } from 'cn';
import { type SubmitHandler, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useRegisterMutation } from '@entities/session';

import { Button } from '@shared/ui/Button';
import { Card, CardContent } from '@shared/ui/Card';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@shared/ui/Field';
import { Input } from '@shared/ui/Input';

import { authErrorKey } from '../model/auth-error';
import { type SignupValues, signupSchema } from '../model/schemas';
import { AuthFormHeader, EmailField } from './AuthFields';
import { ProviderLinks } from './ProviderLinks';

type SignupFormProps = {
  setIsLogin: (isLogin: boolean) => void;
};

export function SignupForm({
  setIsLogin,
  className,
  ...props
}: React.ComponentProps<typeof Card> & SignupFormProps) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const registerMutation = useRegisterMutation();
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    mode: 'onChange',
  });

  const onSubmit: SubmitHandler<SignupValues> = async (data) => {
    setFormErrorKey(null);

    try {
      await registerMutation.mutateAsync(data);
      navigate('/');
    } catch (error) {
      setFormErrorKey(authErrorKey(error, 'signup'));
    }
  };

  return (
    <Card className={cn('auth-form auth-form__card', className)} {...props}>
      <AuthFormHeader login={false} />
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)}>
          <FieldGroup>
            <Field className="auth-form__field">
              <FieldLabel htmlFor="name">{t('auth.fullName')}</FieldLabel>
              <Input
                id="name"
                type="text"
                placeholder={t('auth.namePlaceholder')}
                {...register('name')}
              />
              {errors.name?.message ? (
                <p className="text-sm text-red-300">{t(errors.name.message)}</p>
              ) : null}
            </Field>
            <EmailField
              registration={register('email')}
              error={errors.email?.message}
            />
            <Field className="auth-form__field">
              <FieldLabel htmlFor="password">{t('auth.password')}</FieldLabel>
              <Input id="password" type="password" {...register('password')} />
              {errors.password?.message ? (
                <p className="text-sm text-red-300">{t(errors.password.message)}</p>
              ) : (
                <FieldDescription>{t('auth.passwordHint')}</FieldDescription>
              )}
            </Field>
            {formErrorKey ? (
              <p className="text-sm text-red-300">{t(formErrorKey)}</p>
            ) : null}
            <Field className="auth-form__actions">
              <Button type="submit" disabled={isSubmitting}>
                {t('auth.createAccount')}
              </Button>
              <ProviderLinks />
              <FieldDescription className="auth-form__switch">
                {t('auth.hasAccount')}{' '}
                <button type="button" onClick={() => setIsLogin(true)}>
                  {t('auth.signIn')}
                </button>
              </FieldDescription>
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
