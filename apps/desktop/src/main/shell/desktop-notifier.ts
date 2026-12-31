import type { SettingsStore } from '@tethercat/core';
import { tr } from '@tethercat/i18n';
import type { RoomEvent } from '@tethercat/protocol';
import type { DesktopShell } from './desktop-shell.js';

export interface DesktopNotifierOptions {
  shell: Pick<DesktopShell, 'isWindowFocused' | 'notify'>;
  settings: Pick<SettingsStore, 'get'>;
}

/**
 * 창을 보고 있지 않을 때 확인할 일과 끝난 작업을 이 PC에 알립니다. 잠금 화면에도 보일 수 있어 대화 내용과
 * 방 제목은 넣지 않습니다. 폰의 알림과는 따로입니다.
 */
export class DesktopNotifier {
  readonly #options: DesktopNotifierOptions;
  /** 방마다 마지막 알림 하나만 남깁니다. */
  readonly #shown = new Map<string, () => void>();

  constructor(options: DesktopNotifierOptions) {
    this.#options = options;
  }

  onEvent(event: RoomEvent): void {
    // 폰이나 PC에서 이미 답했습니다.
    if (event.type === 'request.resolved' || event.type === 'run.started') {
      this.#dismiss(event.roomId);
    }
    const message = describe(event);
    if (!message) return;
    const { shell, settings } = this.#options;
    if (!settings.get().notifications || shell.isWindowFocused()) return;
    const { roomId } = event;
    this.#dismiss(roomId);
    this.#shown.set(roomId, shell.notify({ ...message, opens: { roomId } }));
  }

  stop(): void {
    for (const roomId of this.#shown.keys()) this.#dismiss(roomId);
  }

  #dismiss(roomId: string): void {
    this.#shown.get(roomId)?.();
    this.#shown.delete(roomId);
  }
}

/** 사용자가 직접 멈춘 작업은 알리지 않습니다. */
function describe(event: RoomEvent): { title: string; body: string } | undefined {
  if (
    event.type === 'approval.requested' ||
    event.type === 'question.requested' ||
    event.type === 'secret.requested'
  ) {
    return {
      title: tr('확인이 필요해요', 'Needs your approval'),
      body: tr('눌러서 내용을 보고 답해 주세요.', 'Click to see the details and answer.'),
    };
  }
  if (event.type !== 'run.finished' || event.status === 'interrupted') return undefined;
  return event.status === 'done'
    ? {
        title: tr('작업을 마쳤어요', 'Task finished'),
        body: tr('눌러서 결과를 확인해 주세요.', 'Click to see the result.'),
      }
    : {
        title: tr('작업하지 못했어요', 'Task failed'),
        body: tr('눌러서 이유를 확인해 주세요.', 'Click to see why.'),
      };
}
