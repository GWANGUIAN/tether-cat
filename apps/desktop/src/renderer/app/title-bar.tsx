import { SidebarSimpleIcon, TrayArrowDownIcon } from '@phosphor-icons/react';
import { tr } from '@tethercat/protocol';
import { cn, IconButton, Mascot, Tooltip } from '@tethercat/ui';
import { useSyncExternalStore } from 'react';
import type { AppState } from '../../shared/app-state.js';
import { toggleSidebar } from '../features/rooms/index.js';
import { appName } from '../lib/app-name.js';
import { desktop, unwrap, useAction } from '../lib/desktop.js';
import { shortcutText } from '../lib/shortcut.js';

/**
 * 끌어서 옮기기, 두 번 눌러 최대화, 오른쪽 클릭 메뉴는 `app-region: drag`가, 최소화, 최대화, 닫기는
 * 운영체제가 그리는 버튼이 맡습니다. 버튼은 Windows에서는 오른쪽, macOS에서는 왼쪽에 있으며, 그 자리를
 * 뺀 영역이 `titlebar-area-x`와 `titlebar-area-width`입니다.
 */
export function TitleBar({ state }: { state: AppState | undefined }) {
  const isFocused = useWindowFocus();
  const hide = useAction(() => unwrap(desktop.hideToTray()));
  return (
    <header
      data-titlebar
      className="h-(--titlebar-height) shrink-0 bg-surface select-none [app-region:drag]"
    >
      <div
        className={cn(
          'ml-[env(titlebar-area-x,0px)] flex h-full w-[env(titlebar-area-width,100%)] items-center gap-2 pl-1.5 transition-colors',
          isFocused ? 'text-text' : 'text-text-muted',
        )}
      >
        {state?.onboarding === 'done' && (
          <Tooltip
            content={tr(
              `채팅 목록 ${shortcutText(state.app.platform, 'B')}`,
              `Chat list ${shortcutText(state.app.platform, 'B')}`,
            )}
            side="bottom"
          >
            <IconButton
              size="sm"
              label={tr('채팅 목록 접거나 펴기', 'Show or hide chat list')}
              icon={<SidebarSimpleIcon />}
              className="[app-region:no-drag]"
              onClick={toggleSidebar}
            />
          </Tooltip>
        )}
        <Mascot pose="face" size={20} className={cn('ml-1.5', !isFocused && 'opacity-60')} />
        <span className="text-caption font-bold">{appName}</span>
        {/* 맥에서는 창을 닫으면 메뉴 막대로 내려가므로 버튼이 따로 없습니다. */}
        {state?.app.platform === 'windows' && (
          <Tooltip content={tr('트레이로 내리기', 'Minimize to tray')} side="bottom">
            {/* 옆에 Windows가 그리는 버튼과 크기를 맞춥니다. 대화상자가 떠 있어도 누를 수 있습니다. */}
            <button
              type="button"
              aria-label={tr('트레이로 내리기', 'Minimize to tray')}
              onClick={hide.run}
              className={cn(
                'focus-ring pointer-events-auto ml-auto grid h-full w-11.5 shrink-0 place-items-center',
                '-outline-offset-2 transition-colors [app-region:no-drag] hover:bg-surface-strong hover:text-text',
              )}
            >
              <TrayArrowDownIcon aria-hidden className="size-4" />
            </button>
          </Tooltip>
        )}
      </div>
    </header>
  );
}

function subscribeFocus(listener: () => void) {
  window.addEventListener('focus', listener);
  window.addEventListener('blur', listener);
  return () => {
    window.removeEventListener('focus', listener);
    window.removeEventListener('blur', listener);
  };
}

const useWindowFocus = () => useSyncExternalStore(subscribeFocus, () => document.hasFocus());
