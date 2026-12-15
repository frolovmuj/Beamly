import { Menu } from '@base-ui/react/menu';
import { Check, ChevronDown, LayoutGrid, PanelRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { RoomLayout } from '../model/room-layout';

const layouts = {
  speaker: { labelKey: 'meeting.layout.speaker', icon: PanelRight },
  grid: { labelKey: 'meeting.layout.grid', icon: LayoutGrid },
};

const itemClass =
  'flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 outline-none data-highlighted:bg-white/10 data-checked:text-white';

export function LayoutPicker({
  layout,
  onLayout,
}: {
  layout: RoomLayout;
  onLayout: (layout: RoomLayout) => void;
}) {
  const { t } = useTranslation();
  const { labelKey, icon: Icon } = layouts[layout];
  const label = t(labelKey);

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={t('meeting.layout.label', { layout: label })}
        title={t('meeting.layout.choose')}
        className="inline-flex h-9 items-center justify-center gap-2 justify-self-end rounded-full border border-white/10 bg-[#141414] px-2.5 text-sm text-white/90 hover:bg-white/10 sm:px-3"
      >
        <Icon aria-hidden className="size-4" />
        <span className="hidden sm:inline">{label}</span>
        <ChevronDown aria-hidden className="hidden size-4 sm:block" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={8} className="z-50">
          <Menu.Popup
            aria-label={t('meeting.layout.meeting')}
            className="max-h-[min(70dvh,var(--available-height))] w-60 max-w-[90vw] overflow-y-auto rounded-2xl border border-white/10 bg-[#141414] p-1.5 text-sm text-white/80 shadow-xl outline-none"
          >
            <Menu.RadioGroup value={layout}>
              {(['speaker', 'grid'] as const).map((mode) => {
                const { labelKey, icon: ModeIcon } = layouts[mode];
                return (
                  <Menu.RadioItem
                    key={mode}
                    value={mode}
                    className={itemClass}
                    closeOnClick
                    onClick={() => onLayout(mode)}
                  >
                    <ModeIcon aria-hidden className="size-4" />
                    {t(labelKey)}
                    <Menu.RadioItemIndicator className="ml-auto">
                      <Check aria-hidden className="size-4" />
                    </Menu.RadioItemIndicator>
                  </Menu.RadioItem>
                );
              })}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
