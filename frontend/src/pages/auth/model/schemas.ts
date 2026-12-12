import { z } from 'zod';

const email = z.email({ message: 'Введите корректный адрес электронной почты' });
const password = z.string().min(8, {
  message: 'Пароль должен быть не менее 8 символов',
});

export const loginSchema = z.object({
  email,
  password: password.refine((val) => /[^a-zA-Z0-9]/.test(val), {
    error: 'Пароль должен содержать спецсимвол',
  }),
});

export const signupSchema = z.object({
  name: z.string().min(1, { message: 'Введите имя' }),
  email,
  password: password.max(20, {
    message: 'Пароль должен быть не длиннее 20 символов',
  }),
});

export type LoginValues = z.infer<typeof loginSchema>;
export type SignupValues = z.infer<typeof signupSchema>;
