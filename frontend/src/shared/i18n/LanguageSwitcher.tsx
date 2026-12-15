import { cn } from 'cn';
import { useTranslation } from 'react-i18next';

import { SUPPORTED_LOCALES } from './locale';
import { useLocale } from './locale-provider';

type LanguageSwitcherProps = {
  className?: string;
};

export function LanguageSwitcher({ className }: LanguageSwitcherProps) {
  const { locale, setLocale } = useLocale();
  const { t } = useTranslation();

  return (
    <div
      role="group"
      aria-label={t('language.label')}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/40 p-1 text-xs',
        className,
      )}
    >
      {SUPPORTED_LOCALES.map((option) => {
        const active = option === locale;

        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            aria-label={t(`language.${option}`)}
            title={t(`language.${option}`)}
            onClick={() => setLocale(option)}
            className={cn(
              'rounded-full px-2 py-0.5 font-medium uppercase transition-colors',
              active ? 'bg-white text-black' : 'text-white/70 hover:text-white',
            )}
          >
            {option.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
