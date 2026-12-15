import type { FC } from 'react';

import { LanguageSwitcher } from '@shared/i18n';
import { GodRaysBackground } from '@shared/ui/GodRaysBackground';

import { CreateMeetingButton } from './CreateMeetingButton';

export const HomePage: FC = () => {
  return (
    <main className="font-fredoka relative min-h-svh overflow-hidden bg-[#07080f] text-white">
      <GodRaysBackground />
      <LanguageSwitcher className="absolute right-4 top-4 z-20 sm:right-6 sm:top-6" />

      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-[36px] px-6 text-center">
        <h1 className="font-unbounded animate-in fade-in slide-in-from-bottom-4 fill-mode-both duration-700 ease-out motion-reduce:animate-none m-0 text-[clamp(72px,12vw,168px)] leading-[1.1] font-normal tracking-[-0.04em] text-white">
          Beamly
        </h1>

        <CreateMeetingButton />
      </div>
    </main>
  );
};
