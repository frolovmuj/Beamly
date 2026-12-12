import { useState } from 'react';

import { useNavigate } from 'react-router';

import { zodResolver } from '@hookform/resolvers/zod';
import { cn } from 'cn';
import { type SubmitHandler, useForm } from 'react-hook-form';

import { useRegisterMutation } from '@entities/session';

import { ApiError } from '@shared/api';
import { Button } from '@shared/ui/Button';
import { Card, CardContent } from '@shared/ui/Card';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@shared/ui/Field';
import { Input } from '@shared/ui/Input';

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
  const registerMutation = useRegisterMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    mode: 'onChange',
  });

  const onSubmit: SubmitHandler<SignupValues> = async (data) => {
    setFormError(null);

    try {
      await registerMutation.mutateAsync(data);
      navigate('/');
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : 'Не удалось создать аккаунт',
      );
    }
  };

  return (
    <Card className={cn('auth-form auth-form__card', className)} {...props}>
      <AuthFormHeader login={false} />
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)}>
          <FieldGroup>
            <Field className="auth-form__field">
              <FieldLabel htmlFor="name">Full Name</FieldLabel>
              <Input
                id="name"
                type="text"
                placeholder="Your name"
                {...register('name')}
              />
              {errors.name ? (
                <p className="text-sm text-red-300">{errors.name.message}</p>
              ) : null}
            </Field>
            <EmailField
              registration={register('email')}
              error={errors.email?.message}
            />
            <Field className="auth-form__field">
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Input id="password" type="password" {...register('password')} />
              {errors.password ? (
                <p className="text-sm text-red-300">{errors.password.message}</p>
              ) : (
                <FieldDescription>
                  Must be at least 8 characters long.
                </FieldDescription>
              )}
            </Field>
            {formError ? <p className="text-sm text-red-300">{formError}</p> : null}
            <Field className="auth-form__actions">
              <Button type="submit" disabled={isSubmitting}>
                Create account
              </Button>
              <ProviderLinks />
              <FieldDescription className="auth-form__switch">
                Уже есть аккаунт?{' '}
                <button type="button" onClick={() => setIsLogin(true)}>
                  Войти
                </button>
              </FieldDescription>
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
