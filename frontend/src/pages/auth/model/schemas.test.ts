import { describe, expect, it } from 'vitest';

import { loginSchema, signupSchema } from './schemas';

const credentials = { name: 'Jo', email: 'jo@example.com', password: '1234567!' };

describe('auth forms', () => {
  for (const [name, schema] of Object.entries({ loginSchema, signupSchema })) {
    it(`${name} validates email and requires at least eight characters`, () => {
      expect(schema.safeParse(credentials).success).toBe(true);
      expect(schema.safeParse({ ...credentials, email: 'jo' }).success).toBe(false);
      expect(schema.safeParse({ ...credentials, password: '123456!' }).success).toBe(
        false,
      );
    });
  }

  it('requires a special character on login without limiting length', () => {
    expect(
      loginSchema.safeParse({ ...credentials, password: '12345678' }).success,
    ).toBe(false);
    expect(
      loginSchema.safeParse({
        email: credentials.email,
        password: 'a'.repeat(20) + '!',
      }).success,
    ).toBe(true);
  });

  it('requires a name and allows up to 20 plain letters on signup', () => {
    expect(signupSchema.safeParse({ ...credentials, name: '' }).success).toBe(false);
    expect(
      signupSchema.safeParse({ ...credentials, password: 'a'.repeat(20) }).success,
    ).toBe(true);
    expect(
      signupSchema.safeParse({ ...credentials, password: 'a'.repeat(21) }).success,
    ).toBe(false);
  });
});
