import i18next, { type i18n } from 'i18next';

import en from './locales/en.json';
import ru from './locales/ru.json';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale } from './locale';

const resources = {
  en: { translation: en },
  ru: { translation: ru },
};

export function createI18n(locale: Locale): i18n {
  const instance = i18next.createInstance();

  void instance.init({
    resources,
    lng: locale,
    fallbackLng: DEFAULT_LOCALE,
    supportedLngs: [...SUPPORTED_LOCALES],
    initAsync: false,
    interpolation: { escapeValue: false },
    returnNull: false,
  });

  return instance;
}
