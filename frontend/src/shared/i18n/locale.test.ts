import { describe, expect, it } from 'vitest';

import {
  DEFAULT_LOCALE,
  isLocale,
  localeFromAcceptLanguage,
  localeFromCookieHeader,
  localeFromRequest,
  persistLocale,
  resolveLocale,
} from './locale';

describe('resolveLocale', () => {
  it('resolves base tags to a supported locale', () => {
    expect(resolveLocale('ru-RU')).toBe('ru');
    expect(resolveLocale('en-GB')).toBe('en');
    expect(resolveLocale('ru')).toBe('ru');
  });

  it('falls back to the default locale for unsupported or missing tags', () => {
    expect(resolveLocale('de-DE')).toBe(DEFAULT_LOCALE);
    expect(resolveLocale('')).toBe(DEFAULT_LOCALE);
    expect(resolveLocale(null)).toBe(DEFAULT_LOCALE);
    expect(resolveLocale(undefined)).toBe(DEFAULT_LOCALE);
  });
});

describe('isLocale', () => {
  it('accepts only exact supported locales', () => {
    expect(isLocale('en')).toBe(true);
    expect(isLocale('ru')).toBe(true);
    expect(isLocale('en-US')).toBe(false);
    expect(isLocale('')).toBe(false);
    expect(isLocale(null)).toBe(false);
  });
});

describe('localeFromCookieHeader', () => {
  it('reads the locale cookie from a cookie header', () => {
    expect(localeFromCookieHeader('a=b; beamly_locale=ru; c=d')).toBe('ru');
    expect(localeFromCookieHeader('beamly_locale=en')).toBe('en');
  });

  it('returns null when the cookie is absent or invalid', () => {
    expect(localeFromCookieHeader(null)).toBeNull();
    expect(localeFromCookieHeader('a=b')).toBeNull();
    expect(localeFromCookieHeader('beamly_locale=de')).toBeNull();
  });
});

describe('localeFromAcceptLanguage', () => {
  it('returns the highest weighted supported locale', () => {
    expect(localeFromAcceptLanguage('en;q=0.4, ru;q=0.9')).toBe('ru');
    expect(localeFromAcceptLanguage('en-US,en;q=0.9,ru;q=0.8')).toBe('en');
  });

  it('resolves base tags within the header', () => {
    expect(localeFromAcceptLanguage('ru-RU,ru;q=0.9')).toBe('ru');
  });

  it('keeps declaration order when weights are equal', () => {
    expect(localeFromAcceptLanguage('fr;q=0.5, ru;q=0.8,en;q=0.8')).toBe('ru');
  });

  it('ignores wildcards and unsupported locales', () => {
    expect(localeFromAcceptLanguage('*')).toBeNull();
    expect(localeFromAcceptLanguage('*;q=1, ru;q=0.5')).toBe('ru');
    expect(localeFromAcceptLanguage('de-DE,de;q=0.9,fr;q=0.8')).toBeNull();
    expect(localeFromAcceptLanguage(null)).toBeNull();
  });

  it('excludes entries whose quality is zero', () => {
    expect(localeFromAcceptLanguage('ru;q=0, en;q=0.5')).toBe('en');
    expect(localeFromAcceptLanguage('ru;q=0')).toBeNull();
  });
});

describe('localeFromRequest', () => {
  it('prefers the cookie over Accept-Language', () => {
    const headers = new Headers({
      cookie: 'beamly_locale=ru',
      'accept-language': 'en-US,en;q=0.9',
    });

    expect(localeFromRequest(headers)).toBe('ru');
  });

  it('falls back to Accept-Language for an invalid cookie', () => {
    const headers = new Headers({
      cookie: 'beamly_locale=de',
      'accept-language': 'ru-RU,ru;q=0.9',
    });

    expect(localeFromRequest(headers)).toBe('ru');
  });

  it('falls back to the default locale when nothing matches', () => {
    expect(localeFromRequest(new Headers())).toBe(DEFAULT_LOCALE);
    expect(
      localeFromRequest(new Headers({ 'accept-language': 'de-DE' })),
    ).toBe(DEFAULT_LOCALE);
  });
});

describe('persistLocale', () => {
  it('is a no-op without a document', () => {
    expect(() => persistLocale('ru')).not.toThrow();
  });
});
