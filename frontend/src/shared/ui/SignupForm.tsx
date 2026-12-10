import { useState } from 'react';

import { useNavigate } from 'react-router';

import { zodResolver } from '@hookform/resolvers/zod';
import { cn } from 'cn';
import { type SubmitHandler, useForm } from 'react-hook-form';
import { z } from 'zod';

import { ApiError } from '@shared/api/client';
import { useRegisterMutation } from '@shared/auth/auth-queries';
import { Button } from '@shared/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@shared/ui/Card';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@shared/ui/Field';
import { Input } from '@shared/ui/Input';

import { GithubAuthLink } from './GithubAuthLink';
import { TelegramAuthLink } from './TelegramAuthLink';

type SignupFormProps = {
  setIsLogin: (isLogin: boolean) => void;
};

const formSchema = z.object({
  name: z.string().min(1, { message: 'Введите имя' }),
  email: z.email({
    message: 'Введите корректный адрес электронной почты',
  }),
  password: z
    .string()
    .min(8, { message: 'Пароль должен быть не менее 8 символов' })
    .max(20, { message: 'Пароль должен быть не длиннее 20 символов' }),
});

type FormSchema = z.infer<typeof formSchema>;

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
  } = useForm<FormSchema>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
  });

  const onSubmit: SubmitHandler<FormSchema> = async (data) => {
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
      <CardHeader>
        <p className="auth-form__brand">Beamly</p>
        <CardTitle className="auth-form__title">Create your account</CardTitle>
        <CardDescription className="auth-form__description">
          Sign up to start or join a meeting.
        </CardDescription>
      </CardHeader>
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
            <Field className="auth-form__field">
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                {...register('email')}
              />
              {errors.email ? (
                <p className="text-sm text-red-300">{errors.email.message}</p>
              ) : null}
            </Field>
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
              <GithubAuthLink label="Continue with GitHub" />
              <TelegramAuthLink label="Continue with Telegram" />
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
