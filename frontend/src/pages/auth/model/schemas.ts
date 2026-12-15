import { z } from 'zod';

const email = z.email({ message: 'auth.validation.email' });
const password = z.string().min(8, {
  message: 'auth.validation.passwordMin',
});

export const loginSchema = z.object({
  email,
  password: password.refine((val) => /[^a-zA-Z0-9]/.test(val), {
    error: 'auth.validation.passwordSpecial',
  }),
});

export const signupSchema = z.object({
  name: z.string().min(1, { message: 'auth.validation.name' }),
  email,
  password: password.max(20, {
    message: 'auth.validation.passwordMax',
  }),
});

export type LoginValues = z.infer<typeof loginSchema>;
export type SignupValues = z.infer<typeof signupSchema>;
