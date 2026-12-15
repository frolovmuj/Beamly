export const SUPPORTED_LOCALES = ['en', 'ru'] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

export const LOCALE_COOKIE = 'beamly_locale';

export function isLocale(value: string | null | undefined): value is Locale {
  return (
    value != null && (SUPPORTED_LOCALES as readonly string[]).includes(value)
  );
}

export function resolveLocale(value: string | null | undefined): Locale {
  if (!value) {
    return DEFAULT_LOCALE;
  }

  const base = value.trim().toLowerCase().split('-')[0] ?? '';

  return isLocale(base) ? base : DEFAULT_LOCALE;
}

export function localeFromCookieHeader(header: string | null): Locale | null {
  if (!header) {
    return null;
  }

  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');

    if (name === LOCALE_COOKIE) {
      const raw = rest.join('=').trim();
      let value: string;

      try {
        value = decodeURIComponent(raw);
      } catch {
        value = raw;
      }

      return isLocale(value) ? value : null;
    }
  }

  return null;
}

export function localeFromAcceptLanguage(header: string | null): Locale | null {
  if (!header) {
    return null;
  }

  const entries = header
    .split(',')
    .map((entry, index) => {
      const [tagPart, ...params] = entry.trim().split(';');
      let q = 1;

      for (const param of params) {
        const [key, value] = param.trim().split('=');

        if (key?.toLowerCase() === 'q') {
          const parsed = Number.parseFloat(value ?? '');
          q = Number.isFinite(parsed) ? parsed : 0;
        }
      }

      return { tag: (tagPart ?? '').trim(), q, index };
    })
    .filter((entry) => entry.tag !== '' && entry.tag !== '*' && entry.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);

  for (const { tag } of entries) {
    const base = tag.split('-')[0]?.toLowerCase() ?? '';

    if (isLocale(base)) {
      return base;
    }
  }

  return null;
}

export function localeFromRequest(headers: Headers): Locale {
  return (
    localeFromCookieHeader(headers.get('cookie')) ??
    localeFromAcceptLanguage(headers.get('accept-language')) ??
    DEFAULT_LOCALE
  );
}

export function persistLocale(locale: Locale): void {
  if (typeof document === 'undefined') {
    return;
  }

  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}
