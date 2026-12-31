import { tr } from '@tethercat/protocol';
import type { TileStatus } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';
import { platformWords } from '../../../shared/platform-words.js';

const summaries: Record<
  Exclude<AppState['relay']['status'], 'secrets_unavailable'>,
  { status: TileStatus; label: string; detail: string }
> = {
  unregistered: {
    status: 'attention',
    label: tr('등록 필요', 'Registration needed'),
    detail: tr('폰과 연결하려면 이 PC를 등록해 주세요', 'Register this PC to connect your phone'),
  },
  locked: {
    status: 'attention',
    label: tr('다시 등록 필요', 'Register again'),
    detail: tr(
      '저장한 기기 키를 읽을 수 없어요. 다시 등록하면 폰도 다시 연결해야 해요',
      'Can’t read the saved device key. If you register again, you’ll need to reconnect your phones too',
    ),
  },
  connecting: {
    status: 'disconnected',
    label: tr('연결하는 중', 'Connecting'),
    detail: tr('잠시만 기다려 주세요', 'One moment, please'),
  },
  connected: {
    status: 'connected',
    label: tr('연결됨', 'Connected'),
    detail: tr('폰에서 이 PC를 찾을 수 있어요', 'Your phone can find this PC'),
  },
  disconnected: {
    status: 'disconnected',
    label: tr('연결 끊김', 'Disconnected'),
    detail: tr(
      '인터넷이 돌아오면 자동으로 다시 연결해요',
      'Reconnects automatically when the internet is back',
    ),
  },
  rejected: {
    status: 'attention',
    label: tr('다시 등록 필요', 'Register again'),
    detail: tr(
      '중계 서버에 이 PC의 등록 정보가 없어요',
      'The relay server has no registration for this PC',
    ),
  },
};

export const relaySummary = ({ app, relay: { status } }: Pick<AppState, 'app' | 'relay'>) =>
  status === 'secrets_unavailable'
    ? { status: 'attention' as const, ...platformWords[app.platform].secretsUnavailable }
    : summaries[status];
