import type { TileStatus } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';
import { platformWords } from '../../../shared/platform-words.js';

const summaries: Record<
  Exclude<AppState['relay']['status'], 'secrets_unavailable'>,
  { status: TileStatus; label: string; detail: string }
> = {
  unregistered: {
    status: 'attention',
    label: '등록 필요',
    detail: '폰과 연결하려면 이 PC를 등록해 주세요',
  },
  locked: {
    status: 'attention',
    label: '다시 등록 필요',
    detail: '저장한 기기 키를 읽을 수 없어요. 다시 등록하면 폰도 다시 연결해야 해요',
  },
  connecting: { status: 'disconnected', label: '연결하는 중', detail: '잠시만 기다려 주세요' },
  connected: { status: 'connected', label: '연결됨', detail: '폰에서 이 PC를 찾을 수 있어요' },
  disconnected: {
    status: 'disconnected',
    label: '연결 끊김',
    detail: '인터넷이 돌아오면 자동으로 다시 연결해요',
  },
  rejected: {
    status: 'attention',
    label: '다시 등록 필요',
    detail: '중계 서버에 이 PC의 등록 정보가 없어요',
  },
};

export const relaySummary = ({ app, relay: { status } }: Pick<AppState, 'app' | 'relay'>) =>
  status === 'secrets_unavailable'
    ? { status: 'attention' as const, ...platformWords[app.platform].secretsUnavailable }
    : summaries[status];
