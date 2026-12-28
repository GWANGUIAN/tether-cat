import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron';
import { createAppError } from '@tethercat/protocol';
import { channelOf } from '../../shared/ipc-channels.js';
import type { DiagnosticLog } from '../diagnostic-log.js';
import { dispatch } from './dispatch.js';
import type { IpcHandler } from './handlers.js';

/** 앱 화면의 가장 바깥 프레임이 보낸 요청만 받습니다. 다른 페이지나 안쪽 프레임은 거부합니다. */
export function registerIpc(
  handlers: Record<string, IpcHandler>,
  trustedOrigin: string,
  log: DiagnosticLog,
): void {
  const isTrusted = ({ sender, senderFrame }: IpcMainInvokeEvent) =>
    senderFrame !== null &&
    senderFrame === sender.mainFrame &&
    BrowserWindow.fromWebContents(sender) !== null &&
    // 앱 전용 주소는 `origin`이 'null'이라 직접 비교합니다.
    senderFrame.url.startsWith(`${trustedOrigin}/`);

  for (const [method, handler] of Object.entries(handlers)) {
    ipcMain.handle(channelOf(method), (event, input: unknown) => {
      if (isTrusted(event)) return dispatch(method, handler, input, log);
      log.write('ipc.untrusted_sender', { method });
      return { ok: false, error: createAppError('PERMISSION_DENIED', '허용되지 않은 요청입니다.') };
    });
  }
}
