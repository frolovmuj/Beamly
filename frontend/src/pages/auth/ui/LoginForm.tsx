import { useState } from 'react';

import { useNavigate } from 'react-router';

import { zodResolver } from '@hookform/resolvers/zod';
import { cn } from 'cn';
import { type SubmitHandler, useForm } from 'react-hook-form';

import { useLoginMutation } from '@entities/session';

import { ApiError } from '@shared/api';
import { Button } from '@shared/ui/Button';
import { Card, CardContent } from '@shared/ui/Card';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@shared/ui/Field';
import { Input } from '@shared/ui/Input';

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
  const loginMutation = useLoginMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onChange',
  });

  const onSubmit: SubmitHandler<LoginValues> = async (data) => {
    setFormError(null);

    try {
      await loginMutation.mutateAsync(data);
      navigate('/');
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : 'Не удалось войти');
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
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <a
                    href="#"
                    className="ml-auto inline-block text-sm underline-offset-4 hover:underline"
                  >
                    Forgot your password?
                  </a>
                </div>
                <Input
                  id="password"
                  type="password"
                  placeholder="Your password"
                  {...register('password')}
                  required
                />
                {errors.password && (
                  <p className="text-sm text-red-300">{errors.password.message}</p>
                )}
              </Field>
              {formError ? (
                <p className="text-sm text-red-300">{formError}</p>
              ) : null}
              <Field className="auth-form__actions">
                <Button type="submit" disabled={isSubmitting}>
                  Sign in
                </Button>
              </Field>
              <Field className="auth-form__actions">
                <ProviderLinks />
                <FieldDescription className="auth-form__switch">
                  Нет аккаунта?{' '}
                  <button
                    type="button"
                    className="underline underline-offset-4"
                    onClick={() => setIsLogin(false)}
                  >
                    Зарегистрируйтесь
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
